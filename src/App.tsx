import React, { lazy, Suspense, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  type AuditLogEntry,
  type GovernorateCode,
  type ListingStatus,
  type ListingVisibility,
  type OfficeAccount,
  type OfficeStatus,
  type PropertyListing,
} from './types/b2';
import { SEED_AUDIT_LOGS, SEED_OFFICES, SEED_PROPERTIES } from './data/seedData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate, type PhoneSignUpPayload } from './components/AuthGate';

const OfficePortal = lazy(() =>
  import('./portals/office/OfficePortal').then((m) => ({ default: m.OfficePortal }))
);
const AdminPortal = lazy(() =>
  import('./portals/admin/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);

let firebaseBundlePromise: Promise<{
  fb: typeof import('./lib/firebase');
  authMod: typeof import('firebase/auth');
  fsMod: typeof import('firebase/firestore');
}> | null = null;

function loadFirebase() {
  if (!firebaseBundlePromise) {
    firebaseBundlePromise = Promise.all([
      import('./lib/firebase'),
      import('firebase/auth'),
      import('firebase/firestore'),
    ]).then(([fb, authMod, fsMod]) => ({ fb, authMod, fsMod }));
  }
  return firebaseBundlePromise;
}

type ActivePortal =
  | { kind: 'auth' }
  | { kind: 'preview-office'; office: OfficeAccount }
  | { kind: 'preview-admin' }
  | { kind: 'server-office'; token: string; office: OfficeAccount }
  | { kind: 'firebase-office'; user: User; office: OfficeAccount }
  | { kind: 'firebase-admin'; user: User };

function toIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function B2App() {
  const [portal, setPortal] = useState<ActivePortal>({ kind: 'auth' });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<User | null>(null);

  // Local state (used for preview mode AND hydrated by Firestore onSnapshot in real Firebase mode)
  const [offices, setOffices] = useState<OfficeAccount[]>(SEED_OFFICES);
  const [properties, setProperties] = useState<PropertyListing[]>(SEED_PROPERTIES);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(SEED_AUDIT_LOGS);

  useEffect(() => {
    let disposed = false;
    let unsubscribe: (() => void) | null = null;

    const timer = window.setTimeout(() => {
      void loadFirebase().then(({ fb, authMod, fsMod }) => {
        if (disposed) return;
        unsubscribe = authMod.onAuthStateChanged(fb.auth, async (user) => {
          if (disposed) return;
          if (!user) {
            setPendingGoogleUser(null);
            return;
          }

          if (user.email === ADMIN_EMAIL && user.emailVerified) {
            setPendingGoogleUser(null);
            setPortal({ kind: 'firebase-admin', user });
            return;
          }

          try {
            const officeRef = fsMod.doc(fb.db, 'offices', user.uid);
            const snap = await fsMod.getDoc(officeRef);
            if (disposed) return;
            if (snap.exists()) {
              const data = snap.data();
              const office: OfficeAccount = {
                id: snap.id,
                ownerUid: String(data.ownerUid),
                officeName: String(data.officeName),
                licenseNumber: String(data.licenseNumber),
                phone: String(data.phone),
                district: String(data.district ?? ''),
                governorate: data.governorate as GovernorateCode,
                governorateLocked: Boolean(data.governorateLocked),
                status: data.status as OfficeStatus,
                createdAt: toIso(data.createdAt),
                updatedAt: toIso(data.updatedAt),
              };
              setPendingGoogleUser(null);
              setPortal({ kind: 'firebase-office', user, office });
            } else {
              setPendingGoogleUser(user);
              setPortal({ kind: 'auth' });
            }
          } catch (err) {
            fb.handleFirestoreError(err, fb.OperationType.GET, `offices/${user.uid}`);
          }
        });
      });
    }, 50);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      if (unsubscribe) unsubscribe();
    };
  }, []);

  // Load server-persisted listings when signed in via Phone + Password
  useEffect(() => {
    if (portal.kind !== 'server-office') return;
    const { token, office } = portal;
    let cancelled = false;

    fetch('/api/office-properties', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('failed'))))
      .then((data: { properties?: PropertyListing[] }) => {
        if (cancelled) return;
        const ownAndServer = Array.isArray(data.properties) ? data.properties : [];
        const serverIds = new Set(ownAndServer.map((p) => p.id));
        const seedInGov = SEED_PROPERTIES.filter(
          (p) => p.governorate === office.governorate && p.visibility === 'network' && !serverIds.has(p.id)
        );
        setProperties([...ownAndServer, ...seedInGov]);
      })
      .catch(() => {
        if (!cancelled) {
          setProperties(
            SEED_PROPERTIES.filter(
              (p) => p.governorate === office.governorate && p.visibility === 'network'
            )
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [portal.kind === 'server-office' ? portal.token : null]);

  // Real-time Firestore subscriptions when authenticated as Firebase Office
  useEffect(() => {
    if (portal.kind !== 'firebase-office') return;
    const { user, office } = portal;
    let disposed = false;
    let unsub: (() => void) | null = null;

    void loadFirebase().then(({ fb, fsMod }) => {
      if (disposed) return;
      const q = fsMod.query(
        fsMod.collection(fb.db, 'properties'),
        fsMod.or(
          fsMod.where('ownerUid', '==', user.uid),
          fsMod.where('governorate', '==', office.governorate)
        ),
        fsMod.limit(60)
      );
      unsub = fsMod.onSnapshot(
        q,
        (snap) => {
          const liveItems: PropertyListing[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              officeId: String(data.officeId),
              ownerUid: String(data.ownerUid),
              officeName: String(data.officeName),
              governorate: data.governorate as GovernorateCode,
              title: String(data.title),
              description: String(data.description),
              txType: data.txType,
              category: data.category,
              district: String(data.district),
              priceUsd: Number(data.priceUsd),
              areaSqm: Number(data.areaSqm),
              bedrooms: Number(data.bedrooms ?? 0),
              bathrooms: Number(data.bathrooms ?? 0),
              floors: Number(data.floors ?? 1),
              visibility: data.visibility,
              status: data.status,
              imageUrl: String(data.imageUrl ?? ''),
              features: Array.isArray(data.features) ? data.features.map(String) : [],
              createdAt: toIso(data.createdAt),
              updatedAt: toIso(data.updatedAt),
            };
          });
          setProperties(liveItems);
        },
        (err) => fb.handleFirestoreError(err, fb.OperationType.LIST, 'properties')
      );
    });

    return () => {
      disposed = true;
      if (unsub) unsub();
    };
  }, [portal.kind]);

  // Real-time Firestore subscriptions when authenticated as Firebase Admin
  useEffect(() => {
    if (portal.kind !== 'firebase-admin') return;
    let disposed = false;
    const unsubs: (() => void)[] = [];

    void loadFirebase().then(({ fb, fsMod }) => {
      if (disposed) return;
      unsubs.push(
        fsMod.onSnapshot(
          fsMod.query(fsMod.collection(fb.db, 'offices'), fsMod.limit(100)),
          (snap) => {
            setOffices(
              snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  ownerUid: String(data.ownerUid),
                  officeName: String(data.officeName),
                  licenseNumber: String(data.licenseNumber),
                  phone: String(data.phone),
                  district: String(data.district ?? ''),
                  governorate: data.governorate as GovernorateCode,
                  governorateLocked: Boolean(data.governorateLocked),
                  status: data.status as OfficeStatus,
                  createdAt: toIso(data.createdAt),
                  updatedAt: toIso(data.updatedAt),
                };
              })
            );
          },
          (err) => fb.handleFirestoreError(err, fb.OperationType.LIST, 'offices')
        )
      );
      unsubs.push(
        fsMod.onSnapshot(
          fsMod.query(fsMod.collection(fb.db, 'properties'), fsMod.limit(120)),
          (snap) => {
            setProperties(
              snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  officeId: String(data.officeId),
                  ownerUid: String(data.ownerUid),
                  officeName: String(data.officeName),
                  governorate: data.governorate as GovernorateCode,
                  title: String(data.title),
                  description: String(data.description),
                  txType: data.txType,
                  category: data.category,
                  district: String(data.district),
                  priceUsd: Number(data.priceUsd),
                  areaSqm: Number(data.areaSqm),
                  bedrooms: Number(data.bedrooms ?? 0),
                  bathrooms: Number(data.bathrooms ?? 0),
                  floors: Number(data.floors ?? 1),
                  visibility: data.visibility,
                  status: data.status,
                  imageUrl: String(data.imageUrl ?? ''),
                  features: Array.isArray(data.features) ? data.features.map(String) : [],
                  createdAt: toIso(data.createdAt),
                  updatedAt: toIso(data.updatedAt),
                };
              })
            );
          },
          (err) => fb.handleFirestoreError(err, fb.OperationType.LIST, 'properties')
        )
      );
      unsubs.push(
        fsMod.onSnapshot(
          fsMod.query(fsMod.collection(fb.db, 'auditLogs'), fsMod.limit(60)),
          (snap) => {
            setAuditLogs(
              snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  actorUid: String(data.actorUid),
                  targetOfficeId: String(data.targetOfficeId),
                  action: String(data.action),
                  previousGovernorate: data.previousGovernorate,
                  newGovernorate: data.newGovernorate,
                  reason: String(data.reason),
                  createdAt: toIso(data.createdAt),
                };
              })
            );
          },
          (err) => fb.handleFirestoreError(err, fb.OperationType.LIST, 'auditLogs')
        )
      );
    });

    return () => {
      disposed = true;
      unsubs.forEach((fn) => fn());
    };
  }, [portal.kind]);

  const handlePhoneSignIn = async (normalizedPhone964: string, password: string) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalizedPhone964, password }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        token?: string;
        office?: OfficeAccount;
        error?: string;
      };
      if (!response.ok || !data.token || !data.office) {
        setAuthError(data.error || 'رقم الهاتف أو كلمة المرور غير صحيحة.');
        return;
      }
      setPendingGoogleUser(null);
      setPortal({ kind: 'server-office', token: data.token, office: data.office });
    } catch {
      setAuthError('تعذر الاتصال بالخادم، يرجى المحاولة مرة أخرى.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePhoneSignUp = async (payload: PhoneSignUpPayload) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as {
        token?: string;
        office?: OfficeAccount;
        error?: string;
      };
      if (!response.ok || !data.token || !data.office) {
        setAuthError(data.error || 'تعذر إنشاء الحساب حالياً. يرجى المحاولة مجدداً.');
        return;
      }
      setPendingGoogleUser(null);
      setPortal({ kind: 'server-office', token: data.token, office: data.office });
    } catch {
      setAuthError('تعذر الاتصال بالخادم، يرجى المحاولة مرة أخرى.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const { fb, authMod } = await loadFirebase();
      await authMod.signInWithPopup(fb.auth, fb.googleProvider);
    } catch {
      setAuthError(
        'تعذر تسجيل الدخول بحساب Google في هذه الجلسة. يمكنك استخدام المعاينة التفاعلية أدناه.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCompleteOnboarding = async (data: {
    officeName: string;
    licenseNumber: string;
    phone: string;
    district: string;
    governorate: GovernorateCode;
  }) => {
    if (!pendingGoogleUser) return;
    const { fb, fsMod } = await loadFirebase();
    const ref = fsMod.doc(fb.db, 'offices', pendingGoogleUser.uid);
    const payload = {
      ownerUid: pendingGoogleUser.uid,
      officeName: data.officeName,
      licenseNumber: data.licenseNumber,
      phone: data.phone,
      district: data.district,
      governorate: data.governorate,
      governorateLocked: true,
      status: 'active' as const,
      createdAt: fsMod.serverTimestamp(),
      updatedAt: fsMod.serverTimestamp(),
    };
    try {
      await fsMod.setDoc(ref, payload);
      const createdOffice: OfficeAccount = {
        id: pendingGoogleUser.uid,
        ...payload,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setPendingGoogleUser(null);
      setPortal({ kind: 'firebase-office', user: pendingGoogleUser, office: createdOffice });
    } catch (err) {
      fb.handleFirestoreError(err, fb.OperationType.CREATE, `offices/${pendingGoogleUser.uid}`);
    }
  };

  const handlePreviewOffice = (gov: GovernorateCode) => {
    const found =
      offices.find((o) => o.governorate === gov && o.status === 'active') ?? offices[0];
    setProperties(SEED_PROPERTIES);
    setPortal({ kind: 'preview-office', office: found });
  };

  const handlePreviewAdmin = () => {
    setOffices(SEED_OFFICES);
    setProperties(SEED_PROPERTIES);
    setAuditLogs(SEED_AUDIT_LOGS);
    setPortal({ kind: 'preview-admin' });
  };

  const handleSignOut = async () => {
    if (portal.kind === 'firebase-office' || portal.kind === 'firebase-admin' || pendingGoogleUser) {
      const { fb, authMod } = await loadFirebase();
      await authMod.signOut(fb.auth);
    }
    setPendingGoogleUser(null);
    setPortal({ kind: 'auth' });
  };

  // Property mutations (Server / Firebase / Preview)
  const handleCreateProperty = async (
    listing: Omit<PropertyListing, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    if (portal.kind === 'server-office') {
      const response = await fetch('/api/office-properties', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${portal.token}`,
        },
        body: JSON.stringify(listing),
      });
      const data = (await response.json()) as { property?: PropertyListing; error?: string };
      if (!response.ok || !data.property) {
        throw new Error(data.error || 'تعذر حفظ العقار.');
      }
      setProperties((prev) => [data.property!, ...prev]);
      return;
    }

    if (portal.kind === 'firebase-office') {
      const { fb, fsMod } = await loadFirebase();
      try {
        await fsMod.addDoc(fsMod.collection(fb.db, 'properties'), {
          ...listing,
          createdAt: fsMod.serverTimestamp(),
          updatedAt: fsMod.serverTimestamp(),
        });
      } catch (err) {
        fb.handleFirestoreError(err, fb.OperationType.CREATE, 'properties');
      }
      return;
    }

    const now = new Date().toISOString();
    const newItem: PropertyListing = {
      ...listing,
      id: `prop-local-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
    };
    setProperties((prev) => [newItem, ...prev]);
  };

  const handleToggleVisibility = async (id: string, next: ListingVisibility) => {
    if (portal.kind === 'server-office') {
      const response = await fetch(`/api/office-properties/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${portal.token}`,
        },
        body: JSON.stringify({ visibility: next }),
      });
      if (response.ok) {
        setProperties((prev) =>
          prev.map((p) => (p.id === id ? { ...p, visibility: next, updatedAt: new Date().toISOString() } : p))
        );
      }
      return;
    }
    if (portal.kind === 'firebase-office') {
      const { fb, fsMod } = await loadFirebase();
      try {
        await fsMod.updateDoc(fsMod.doc(fb.db, 'properties', id), {
          visibility: next,
          updatedAt: fsMod.serverTimestamp(),
        });
      } catch (err) {
        fb.handleFirestoreError(err, fb.OperationType.UPDATE, `properties/${id}`);
      }
      return;
    }
    setProperties((prev) =>
      prev.map((p) => (p.id === id ? { ...p, visibility: next, updatedAt: new Date().toISOString() } : p))
    );
  };

  const handleChangePropertyStatus = async (id: string, next: ListingStatus) => {
    if (portal.kind === 'server-office') {
      const response = await fetch(`/api/office-properties/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${portal.token}`,
        },
        body: JSON.stringify({ status: next }),
      });
      if (response.ok) {
        setProperties((prev) =>
          prev.map((p) => (p.id === id ? { ...p, status: next, updatedAt: new Date().toISOString() } : p))
        );
      }
      return;
    }
    if (portal.kind === 'firebase-office' || portal.kind === 'firebase-admin') {
      const { fb, fsMod } = await loadFirebase();
      try {
        await fsMod.updateDoc(fsMod.doc(fb.db, 'properties', id), {
          status: next,
          updatedAt: fsMod.serverTimestamp(),
        });
      } catch (err) {
        fb.handleFirestoreError(err, fb.OperationType.UPDATE, `properties/${id}`);
      }
      return;
    }
    setProperties((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: next, updatedAt: new Date().toISOString() } : p))
    );
  };

  const handleDeleteProperty = async (id: string) => {
    if (portal.kind === 'server-office') {
      const response = await fetch(`/api/office-properties/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${portal.token}` },
      });
      if (response.ok) {
        setProperties((prev) => prev.filter((p) => p.id !== id));
      }
      return;
    }
    if (portal.kind === 'firebase-office') {
      const { fb, fsMod } = await loadFirebase();
      try {
        await fsMod.deleteDoc(fsMod.doc(fb.db, 'properties', id));
      } catch (err) {
        fb.handleFirestoreError(err, fb.OperationType.DELETE, `properties/${id}`);
      }
      return;
    }
    setProperties((prev) => prev.filter((p) => p.id !== id));
  };

  const handleUpdateOfficeProfile = async (patch: {
    officeName: string;
    phone: string;
    district: string;
  }) => {
    if (portal.kind === 'server-office') {
      const response = await fetch('/api/auth/office', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${portal.token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = (await response.json()) as { office?: OfficeAccount };
      if (response.ok && data.office) {
        setPortal({ kind: 'server-office', token: portal.token, office: data.office });
      }
      return;
    }
    if (portal.kind === 'firebase-office') {
      const { fb, fsMod } = await loadFirebase();
      try {
        await fsMod.updateDoc(fsMod.doc(fb.db, 'offices', portal.office.id), {
          officeName: patch.officeName,
          phone: patch.phone,
          district: patch.district,
          updatedAt: fsMod.serverTimestamp(),
        });
        setPortal({
          ...portal,
          office: { ...portal.office, ...patch, updatedAt: new Date().toISOString() },
        });
      } catch (err) {
        fb.handleFirestoreError(err, fb.OperationType.UPDATE, `offices/${portal.office.id}`);
      }
      return;
    }
    if (portal.kind === 'preview-office') {
      const updated = { ...portal.office, ...patch, updatedAt: new Date().toISOString() };
      setOffices((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setPortal({ kind: 'preview-office', office: updated });
    }
  };

  // Admin actions
  const handleChangeOfficeStatus = async (officeId: string, status: OfficeStatus) => {
    if (portal.kind === 'firebase-admin') {
      const { fb, fsMod } = await loadFirebase();
      try {
        await fsMod.updateDoc(fsMod.doc(fb.db, 'offices', officeId), {
          status,
          updatedAt: fsMod.serverTimestamp(),
        });
      } catch (err) {
        fb.handleFirestoreError(err, fb.OperationType.UPDATE, `offices/${officeId}`);
      }
      return;
    }
    setOffices((prev) =>
      prev.map((o) => (o.id === officeId ? { ...o, status, updatedAt: new Date().toISOString() } : o))
    );
  };

  const handleOverrideGovernorate = async (params: {
    officeId: string;
    nextGovernorate: GovernorateCode;
    reason: string;
  }) => {
    const target = offices.find((o) => o.id === params.officeId);
    if (!target) return;

    if (portal.kind === 'firebase-admin') {
      const { fb, fsMod } = await loadFirebase();
      try {
        await fsMod.updateDoc(fsMod.doc(fb.db, 'offices', params.officeId), {
          governorate: params.nextGovernorate,
          governorateLocked: true,
          updatedAt: fsMod.serverTimestamp(),
        });
        await fsMod.addDoc(fsMod.collection(fb.db, 'auditLogs'), {
          actorUid: portal.user.uid,
          targetOfficeId: params.officeId,
          action: 'تعديل استثنائي للمحافظة المثبتة',
          previousGovernorate: target.governorate,
          newGovernorate: params.nextGovernorate,
          reason: params.reason,
          createdAt: fsMod.serverTimestamp(),
        });
      } catch (err) {
        fb.handleFirestoreError(err, fb.OperationType.UPDATE, `offices/${params.officeId}`);
      }
      return;
    }

    const now = new Date().toISOString();
    setOffices((prev) =>
      prev.map((o) =>
        o.id === params.officeId
          ? { ...o, governorate: params.nextGovernorate, governorateLocked: true, updatedAt: now }
          : o
      )
    );
    setAuditLogs((prev) => [
      {
        id: `audit-${Date.now()}`,
        actorUid: 'admin-preview',
        targetOfficeId: params.officeId,
        targetOfficeName: target.officeName,
        action: 'تعديل استثنائي للمحافظة المثبتة',
        previousGovernorate: target.governorate,
        newGovernorate: params.nextGovernorate,
        reason: params.reason,
        createdAt: now,
      },
      ...prev,
    ]);
  };

  if (portal.kind === 'firebase-admin' || portal.kind === 'preview-admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#f3f6f5] text-sm font-semibold text-[#118A68]">
            جاري فتح لوحة الإدارة...
          </div>
        }
      >
        <AdminPortal
          adminEmail={portal.kind === 'firebase-admin' ? portal.user.email || ADMIN_EMAIL : ADMIN_EMAIL}
          isPreview={portal.kind === 'preview-admin'}
          offices={offices}
          properties={properties}
          auditLogs={auditLogs}
          onChangeOfficeStatus={handleChangeOfficeStatus}
          onOverrideGovernorate={handleOverrideGovernorate}
          onModerateProperty={handleChangePropertyStatus}
          onSignOut={handleSignOut}
        />
      </Suspense>
    );
  }

  if (
    portal.kind === 'firebase-office' ||
    portal.kind === 'server-office' ||
    portal.kind === 'preview-office'
  ) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#f3f6f5] text-sm font-semibold text-[#118A68]">
            جاري تحميل بوابة المكتب...
          </div>
        }
      >
        <OfficePortal
          office={portal.office}
          allProperties={properties}
          isPreview={portal.kind === 'preview-office'}
          onCreateProperty={handleCreateProperty}
          onToggleVisibility={handleToggleVisibility}
          onChangeStatus={handleChangePropertyStatus}
          onDeleteProperty={handleDeleteProperty}
          onUpdateOfficeProfile={handleUpdateOfficeProfile}
          onSignOut={handleSignOut}
        />
      </Suspense>
    );
  }

  return (
    <AuthGate
      onPhoneSignIn={handlePhoneSignIn}
      onPhoneSignUp={handlePhoneSignUp}
      onGoogleAdminSignIn={handleGoogleAdminSignIn}
      onPreviewOffice={handlePreviewOffice}
      onPreviewAdmin={handlePreviewAdmin}
      authLoading={authLoading}
      authError={authError}
      onClearError={() => setAuthError(null)}
      needsOnboarding={Boolean(pendingGoogleUser)}
      onboardingIdentity={pendingGoogleUser?.email || ''}
      onCompleteOnboarding={handleCompleteOnboarding}
      onSignOut={handleSignOut}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <B2App />
    </ErrorBoundary>
  );
}
