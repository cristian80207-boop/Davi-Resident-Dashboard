import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeId, sha256Hex } from '../lib/crypto';
import { seedTenantWorkspace } from '../lib/tenantSeed';
import type {
  AuditLog,
  DocumentRecord,
  KpiSnapshot,
  MaintenanceOrder,
  OwnerProfile,
  PaymentLedger,
  ResidentProfile,
  RoleType,
  TenantWorkspace,
  UserProfile,
  VerificationCycle,
  VerificationRelease,
} from '../types/governance';

export function useAuthAndTenant() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isProvisioning, setIsProvisioning] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [tenantWorkspace, setTenantWorkspace] = useState<TenantWorkspace | null>(null);
  const [activeRolePerspective, setActiveRolePerspective] = useState<RoleType>('SUPER_ADMIN');

  const [residents, setResidents] = useState<ResidentProfile[]>([]);
  const [owners, setOwners] = useState<OwnerProfile[]>([]);
  const [verifications, setVerifications] = useState<VerificationCycle[]>([]);
  const [releases, setReleases] = useState<VerificationRelease[]>([]);
  const [payments, setPayments] = useState<PaymentLedger[]>([]);
  const [kpiSnapshots, setKpiSnapshots] = useState<KpiSnapshot[]>([]);
  const [maintenanceOrders, setMaintenanceOrders] = useState<MaintenanceOrder[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Sign-in failed.');
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  // Auth listener + automatic workspace bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setTenantWorkspace(null);
        setResidents([]);
        setOwners([]);
        setVerifications([]);
        setReleases([]);
        setPayments([]);
        setKpiSnapshots([]);
        setMaintenanceOrders([]);
        setDocuments([]);
        setAuditLogs([]);
        setAuthReady(true);
        return;
      }

      setIsProvisioning(true);
      try {
        const userRef = doc(db, 'users', user.uid);
        let snap;
        try {
          snap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }

        const isBootstrappedAdmin = user.email === 'crisis80215@gmail.com' && user.emailVerified;
        const defaultTenantId = isBootstrappedAdmin
          ? 'tnt_roaring_fork_cap'
          : `tnt_${sanitizeId(user.uid).slice(0, 24)}`;

        if (!snap || !snap.exists()) {
          const initialRole: RoleType = isBootstrappedAdmin ? 'SUPER_ADMIN' : 'RESIDENT';
          const tenantDocRef = doc(db, 'tenants', defaultTenantId);
          const tenantSnap = await getDoc(tenantDocRef);

          if (!tenantSnap.exists()) {
            await seedTenantWorkspace({
              tenantId: defaultTenantId,
              tenantName: isBootstrappedAdmin ? 'Roaring Fork Capital — Rollero OS' : `${user.displayName || 'Portfolio'} Workspace`,
              ownerUid: user.uid,
              ownerEmail: user.email || 'operator@rollero.os',
              ownerName: user.displayName || 'Elena Vasquez',
            });
          }

          await setDoc(userRef, {
            uid: user.uid,
            email: user.email || 'user@rollero.os',
            displayName: user.displayName || 'Portfolio User',
            tenantId: defaultTenantId,
            role: initialRole,
            accessibleProperties: ['prop_aspen_ridge', 'prop_oak_ridge_01', 'prop_pine_crest_04'],
            unitId: 'unit_402B',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const newSnap = await getDoc(userRef);
          const profileData = newSnap.data() as UserProfile;
          setUserProfile(profileData);
          setActiveRolePerspective(isBootstrappedAdmin ? 'SUPER_ADMIN' : 'TENANT_ADMIN');
        } else {
          const profileData = snap.data() as UserProfile;
          setUserProfile(profileData);
          const tenantDocRef = doc(db, 'tenants', profileData.tenantId);
          const tenantSnap = await getDoc(tenantDocRef);
          if (!tenantSnap.exists()) {
            await seedTenantWorkspace({
              tenantId: profileData.tenantId,
              tenantName: 'Roaring Fork Capital — Rollero OS',
              ownerUid: user.uid,
              ownerEmail: user.email || 'operator@rollero.os',
              ownerName: user.displayName || 'Elena Vasquez',
            });
          }
          setActiveRolePerspective(
            profileData.role === 'RESIDENT' && tenantSnap.data()?.ownerUid === user.uid
              ? 'TENANT_ADMIN'
              : profileData.role,
          );
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize tenant workspace.');
      } finally {
        setIsProvisioning(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // Real-time Firestore listeners once authReady & userProfile are established
  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile) return;

    const tid = userProfile.tenantId;
    const uid = firebaseUser.uid;
    const unsubs: Array<() => void> = [];

    const tenantRef = doc(db, 'tenants', tid);
    unsubs.push(
      onSnapshot(
        tenantRef,
        (snap) => {
          if (snap.exists()) {
            setTenantWorkspace(snap.data() as TenantWorkspace);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `tenants/${tid}`),
      ),
    );

    const isWorkspaceOwnerOrSuper =
      userProfile.role === 'SUPER_ADMIN' ||
      userProfile.role === 'TENANT_ADMIN' ||
      userProfile.role === 'EXPERIENCE_MANAGER' ||
      userProfile.role === 'AUDIT_OBSERVER' ||
      tenantWorkspace?.ownerUid === uid;

    // Helper for query construction matching allow list rules (no get() in rules!)
    const ownerFilterField = isWorkspaceOwnerOrSuper ? 'tenantOwnerUid' : 'residentUid';

    if (isWorkspaceOwnerOrSuper || userProfile.role === 'RESIDENT') {
      const resQ = query(collection(db, 'tenants', tid, 'resident_profiles'), where(ownerFilterField, '==', uid));
      unsubs.push(
        onSnapshot(
          resQ,
          (snap) => setResidents(snap.docs.map((d) => d.data() as ResidentProfile)),
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/resident_profiles`),
        ),
      );

      const vrfQ = query(collection(db, 'tenants', tid, 'verifications_120day'), where(ownerFilterField, '==', uid));
      unsubs.push(
        onSnapshot(
          vrfQ,
          (snap) => setVerifications(snap.docs.map((d) => d.data() as VerificationCycle)),
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/verifications_120day`),
        ),
      );

      const relQ = query(
        collection(db, 'tenants', tid, 'verification_vault_releases'),
        where(ownerFilterField, '==', uid),
      );
      unsubs.push(
        onSnapshot(
          relQ,
          (snap) => setReleases(snap.docs.map((d) => d.data() as VerificationRelease)),
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/verification_vault_releases`),
        ),
      );

      const payQ = query(collection(db, 'tenants', tid, 'payment_ledgers'), where(ownerFilterField, '==', uid));
      unsubs.push(
        onSnapshot(
          payQ,
          (snap) => setPayments(snap.docs.map((d) => d.data() as PaymentLedger)),
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/payment_ledgers`),
        ),
      );

      const ordQ = query(collection(db, 'tenants', tid, 'maintenance_orders'), where(ownerFilterField, '==', uid));
      unsubs.push(
        onSnapshot(
          ordQ,
          (snap) => setMaintenanceOrders(snap.docs.map((d) => d.data() as MaintenanceOrder)),
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/maintenance_orders`),
        ),
      );
    }

    if (isWorkspaceOwnerOrSuper || userProfile.role === 'PROPERTY_OWNER_INVESTOR') {
      const kpiFilter = isWorkspaceOwnerOrSuper ? 'tenantOwnerUid' : 'investorUid';
      const ownQ = query(collection(db, 'tenants', tid, 'owner_profiles'), where(kpiFilter, '==', uid));
      unsubs.push(
        onSnapshot(
          ownQ,
          (snap) => setOwners(snap.docs.map((d) => d.data() as OwnerProfile)),
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/owner_profiles`),
        ),
      );

      const kpiQ = query(collection(db, 'tenants', tid, 'kpi_snapshots'), where(kpiFilter, '==', uid));
      unsubs.push(
        onSnapshot(
          kpiQ,
          (snap) => setKpiSnapshots(snap.docs.map((d) => d.data() as KpiSnapshot)),
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/kpi_snapshots`),
        ),
      );
    }

    const docFilter = isWorkspaceOwnerOrSuper ? 'tenantOwnerUid' : 'ownerUid';
    const docQ = query(collection(db, 'tenants', tid, 'document_registry'), where(docFilter, '==', uid));
    unsubs.push(
      onSnapshot(
        docQ,
        (snap) => setDocuments(snap.docs.map((d) => d.data() as DocumentRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/document_registry`),
      ),
    );

    if (isWorkspaceOwnerOrSuper) {
      const audQ = query(collection(db, 'tenants', tid, 'audit_logs'), where('tenantOwnerUid', '==', uid));
      unsubs.push(
        onSnapshot(
          audQ,
          (snap) => {
            const list = snap.docs.map((d) => d.data() as AuditLog);
            list.sort((a, b) => b.timestampUtc.localeCompare(a.timestampUtc));
            setAuditLogs(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `tenants/${tid}/audit_logs`),
        ),
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, userProfile, tenantWorkspace?.ownerUid]);

  const appendAuditLog = useCallback(
    async (params: {
      actionType: AuditLog['actionType'];
      resourceAffected: string;
      payloadData: string;
      providerTarget?: string;
      consentValidUntil?: string;
    }) => {
      if (!firebaseUser || !userProfile || !tenantWorkspace) return;
      const tid = userProfile.tenantId;
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const payloadSha256 = await sha256Hex(params.payloadData);

      const entry: Record<string, unknown> = {
        logId,
        timestampUtc: nowIso,
        tenantId: tid,
        tenantOwnerUid: tenantWorkspace.ownerUid,
        auditorUid: tenantWorkspace.ownerUid,
        managerUid: tenantWorkspace.ownerUid,
        actorUid: firebaseUser.uid,
        actorRole: activeRolePerspective,
        actorIp: '192.0.2.45',
        actionType: params.actionType,
        resourceAffected: params.resourceAffected,
        payloadSha256,
        createdAt: serverTimestamp(),
      };
      if (params.providerTarget) entry.providerTarget = params.providerTarget;
      if (params.consentValidUntil) entry.consentValidUntil = params.consentValidUntil;

      try {
        await setDoc(doc(db, 'tenants', tid, 'audit_logs', logId), entry);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tenants/${tid}/audit_logs/${logId}`);
      }
    },
    [firebaseUser, userProfile, tenantWorkspace, activeRolePerspective],
  );

  const updateTenantTier = useCallback(
    async (tier: TenantWorkspace['tier'], unitCount: number, pupmRateCents: number) => {
      if (!userProfile || !tenantWorkspace) return;
      const tid = userProfile.tenantId;
      try {
        await updateDoc(doc(db, 'tenants', tid), {
          tier,
          unitCount,
          pupmRateCents,
          updatedAt: serverTimestamp(),
        });
        await appendAuditLog({
          actionType: 'CUSTOM_CLAIM_MODIFIED',
          resourceAffected: `/tenants/${tid}`,
          payloadData: JSON.stringify({ tier, unitCount, pupmRateCents }),
          providerTarget: 'Rollero OS Commercial Tier Config',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tenants/${tid}`);
      }
    },
    [userProfile, tenantWorkspace, appendAuditLog],
  );

  return {
    firebaseUser,
    authReady,
    authError,
    isProvisioning,
    userProfile,
    tenantWorkspace,
    activeRolePerspective,
    setActiveRolePerspective,
    residents,
    owners,
    verifications,
    releases,
    payments,
    kpiSnapshots,
    maintenanceOrders,
    documents,
    auditLogs,
    loginWithGoogle,
    logout,
    appendAuditLog,
    updateTenantTier,
  };
}
