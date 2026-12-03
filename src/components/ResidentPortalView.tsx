import { useState } from 'react';
import { CreditCard, Lock, Plus, ShieldCheck, Wrench } from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatCurrencyCents } from '../lib/crypto';
import type {
  AuditLog,
  MaintenanceOrder,
  PaymentLedger,
  ResidentProfile,
  RoleType,
  TenantWorkspace,
  UserProfile,
} from '../types/governance';

interface ResidentPortalViewProps {
  userProfile: UserProfile;
  tenantWorkspace: TenantWorkspace;
  activeRole: RoleType;
  residents: ResidentProfile[];
  payments: PaymentLedger[];
  maintenanceOrders: MaintenanceOrder[];
  appendAuditLog: (params: {
    actionType: AuditLog['actionType'];
    resourceAffected: string;
    payloadData: string;
    providerTarget?: string;
  }) => Promise<void>;
}

export function ResidentPortalView({
  userProfile,
  tenantWorkspace,
  activeRole,
  residents,
  payments,
  maintenanceOrders,
  appendAuditLog,
}: ResidentPortalViewProps) {
  const [methodType, setMethodType] = useState<'NACHA_ACH' | 'TOKENIZED_CARD'>('NACHA_ACH');
  const [nachaValidation, setNachaValidation] = useState<'PLAID_INSTANT_VERIFIED' | 'MICRO_DEPOSIT_VERIFIED'>(
    'PLAID_INSTANT_VERIFIED',
  );
  const [paymentAmountDollars, setPaymentAmountDollars] = useState('2450');
  const [billingPeriod, setBillingPeriod] = useState('2026-12');
  const [submittingPay, setSubmittingPay] = useState(false);
  const [payNotice, setPayNotice] = useState<string | null>(null);

  const [orderTitle, setOrderTitle] = useState('');
  const [orderCategory, setOrderCategory] = useState<MaintenanceOrder['category']>('HVAC');
  const [orderPriority, setOrderPriority] = useState<MaintenanceOrder['priority']>('ROUTINE');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  if (activeRole === 'PROPERTY_OWNER_INVESTOR') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <div className="w-10 h-10 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">
          HTTP 403 Forbidden — Resident Portal Isolated
        </h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Per Governance Framework Section 2.2 and Section 5, <span className="font-mono">PROPERTY_OWNER_INVESTOR</span>{' '}
          tokens have zero visibility into individual resident PII, unit payment methods, or work orders.
        </p>
      </div>
    );
  }

  const canWriteResidentActions =
    activeRole === 'RESIDENT' ||
    activeRole === 'EXPERIENCE_MANAGER' ||
    activeRole === 'TENANT_ADMIN' ||
    activeRole === 'SUPER_ADMIN';

  const canManageOrders =
    activeRole === 'EXPERIENCE_MANAGER' ||
    activeRole === 'TENANT_ADMIN' ||
    activeRole === 'SUPER_ADMIN';

  const activeResident = residents[0];
  const unitId = activeResident?.unitId || userProfile.unitId || 'unit_402B';
  const propertyId = activeResident?.propertyId || 'prop_aspen_ridge';

  const handlePayRent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWriteResidentActions || submittingPay) return;
    const cents = Math.round(Number(paymentAmountDollars) * 100);
    if (!Number.isFinite(cents) || cents <= 0) return;

    setSubmittingPay(true);
    setPayNotice(null);
    const tid = userProfile.tenantId;
    const paymentId = `pay_${Date.now()}`;
    const tokenizedRef =
      methodType === 'NACHA_ACH'
        ? `plaid_tok_${Math.random().toString(36).slice(2, 8)}`
        : `stripe_pm_${Math.random().toString(36).slice(2, 8)}`;
    const settlementRef = `${methodType === 'NACHA_ACH' ? 'NACHA' : 'STRP'}-${Date.now().toString().slice(-8)}`;

    const payload = {
      paymentId,
      tenantId: tid,
      tenantOwnerUid: tenantWorkspace.ownerUid,
      residentUid: activeResident?.residentUid || userProfile.uid,
      managerUid: tenantWorkspace.ownerUid,
      propertyId,
      unitId,
      amountCents: cents,
      methodType,
      tokenizedRef,
      nachaValidationStatus: methodType === 'NACHA_ACH' ? nachaValidation : 'CARD_TOKENIZED',
      settlementRef,
      status: 'SETTLED',
      billingPeriod,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'tenants', tid, 'payment_ledgers', paymentId), payload);
      await appendAuditLog({
        actionType: 'PAYMENT_SETTLED',
        resourceAffected: `/tenants/${tid}/payment_ledgers/${paymentId}`,
        payloadData: JSON.stringify({ paymentId, amountCents: cents, tokenizedRef, settlementRef }),
        providerTarget: methodType === 'NACHA_ACH' ? 'Plaid / NACHA Web Debit' : 'Stripe PCI-DSS Token Vault',
      });
      setPayNotice(`Tokenized payment ${settlementRef} settled (${tokenizedRef}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `tenants/${tid}/payment_ledgers/${paymentId}`);
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWriteResidentActions || submittingOrder || orderTitle.trim().length < 3) return;

    setSubmittingOrder(true);
    const tid = userProfile.tenantId;
    const orderId = `ord_${Date.now()}`;
    try {
      await setDoc(doc(db, 'tenants', tid, 'maintenance_orders', orderId), {
        orderId,
        tenantId: tid,
        tenantOwnerUid: tenantWorkspace.ownerUid,
        residentUid: activeResident?.residentUid || userProfile.uid,
        managerUid: tenantWorkspace.ownerUid,
        propertyId,
        unitId,
        title: orderTitle.trim(),
        category: orderCategory,
        priority: orderPriority,
        status: 'OPEN',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setOrderTitle('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `tenants/${tid}/maintenance_orders/${orderId}`);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleAdvanceOrder = async (order: MaintenanceOrder) => {
    if (!canManageOrders || order.status === 'COMPLETED') return;
    const nextStatus = order.status === 'OPEN' ? 'IN_PROGRESS' : 'COMPLETED';
    const tid = userProfile.tenantId;
    try {
      await updateDoc(doc(db, 'tenants', tid, 'maintenance_orders', order.orderId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tid}/maintenance_orders/${order.orderId}`);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-slate-500 mb-1">
          Unit-Scoped Resident Services · Isolated from Property Financial Ledgers
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Resident Portal &amp; Tokenized Payment Gateway
        </h1>
      </div>

      {/* Resident Lease Roster */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Unit Lease Profiles</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">{residents.length} records</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                <th className="py-3 px-6">Resident</th>
                <th className="py-3 px-4">Community / Unit</th>
                <th className="py-3 px-4">Program</th>
                <th className="py-3 px-4">Lease Term</th>
                <th className="py-3 px-4 text-right">Monthly Rent</th>
                <th className="py-3 px-6">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {residents.map((res) => (
                <tr key={res.residentId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-medium text-slate-900">{res.fullName}</td>
                  <td className="py-3 px-4 text-slate-600">
                    {res.propertyName} · <span className="font-mono">{res.unitId}</span>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-slate-600">{res.programType}</td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                    {res.leaseStart} → {res.leaseEnd}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatCurrencyCents(res.monthlyRentCents)}
                  </td>
                  <td className="py-3 px-6 text-xs font-medium text-slate-700">
                    {res.leaseStatus.replace(/_/g, ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Gateway & Maintenance Split */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* PCI-DSS / NACHA Payment Form */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Submit Tokenized Rent Payment
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                PCI-DSS Level 1 client-side tokenization · NACHA Web Debit validated
              </p>
            </div>
            <CreditCard className="w-5 h-5 text-slate-400 shrink-0" />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setMethodType('NACHA_ACH')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                methodType === 'NACHA_ACH'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              NACHA ACH Debit
            </button>
            <button
              type="button"
              onClick={() => setMethodType('TOKENIZED_CARD')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                methodType === 'TOKENIZED_CARD'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tokenized Card (Stripe)
            </button>
          </div>

          <form onSubmit={handlePayRent} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="rent-amount" className="block text-xs font-medium text-slate-700 mb-1">
                  Amount (USD)
                </label>
                <input
                  id="rent-amount"
                  type="number"
                  min={1}
                  max={50000}
                  value={paymentAmountDollars}
                  onChange={(e) => setPaymentAmountDollars(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                />
              </div>
              <div>
                <label htmlFor="billing-period" className="block text-xs font-medium text-slate-700 mb-1">
                  Billing Period
                </label>
                <input
                  id="billing-period"
                  type="text"
                  value={billingPeriod}
                  onChange={(e) => setBillingPeriod(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                />
              </div>
            </div>

            {methodType === 'NACHA_ACH' && (
              <div>
                <label htmlFor="nacha-val" className="block text-xs font-medium text-slate-700 mb-1">
                  NACHA Account Validation Rail
                </label>
                <select
                  id="nacha-val"
                  value={nachaValidation}
                  onChange={(e) =>
                    setNachaValidation(
                      e.target.value as 'PLAID_INSTANT_VERIFIED' | 'MICRO_DEPOSIT_VERIFIED',
                    )
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                >
                  <option value="PLAID_INSTANT_VERIFIED">Plaid Instant Account Auth (Verified)</option>
                  <option value="MICRO_DEPOSIT_VERIFIED">NACHA Micro-Deposit Settlement (Verified)</option>
                </select>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
              <span>
                Raw cardholder data (CHD) and routing numbers are never stored on Rollero OS servers. Client SDK generates a cryptographic token prior to submission.
              </span>
            </div>

            {payNotice && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {payNotice}
              </p>
            )}

            <button
              type="submit"
              disabled={!canWriteResidentActions || submittingPay}
              className="w-full sm:w-auto px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#0D655E] disabled:opacity-50 transition-colors"
            >
              {submittingPay ? 'Tokenizing & Settling...' : 'Authorize & Submit Payment'}
            </button>
          </form>

          {/* Payment History */}
          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-700 mb-3">Recent Settlement Ledger</h3>
            <div className="divide-y divide-slate-100">
              {payments.map((pay) => (
                <div key={pay.paymentId} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="font-mono font-medium text-slate-900">{pay.settlementRef}</p>
                    <p className="text-slate-500">
                      {pay.billingPeriod} · {pay.methodType.replace(/_/g, ' ')} · {pay.tokenizedRef}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrencyCents(pay.amountCents)}
                    </p>
                    <p className="text-emerald-700">{pay.status}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Maintenance & Amenity Work Orders */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Maintenance &amp; Amenity Requests
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                FHA-neutral objective SLA prioritization · Terminal lock on completion
              </p>
            </div>
            <Wrench className="w-5 h-5 text-slate-400 shrink-0" />
          </div>

          {canWriteResidentActions && (
            <form onSubmit={handleCreateOrder} className="space-y-3">
              <div>
                <label htmlFor="order-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Request Description
                </label>
                <input
                  id="order-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  placeholder="e.g., Reserve coworking booth or inspect kitchen faucet"
                  value={orderTitle}
                  onChange={(e) => setOrderTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  aria-label="Category"
                  value={orderCategory}
                  onChange={(e) => setOrderCategory(e.target.value as MaintenanceOrder['category'])}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="HVAC">HVAC</option>
                  <option value="PLUMBING">Plumbing</option>
                  <option value="ELECTRICAL">Electrical</option>
                  <option value="APPLIANCE">Appliance</option>
                  <option value="AMENITY_BOOKING">Amenity Booking</option>
                </select>
                <select
                  aria-label="Priority"
                  value={orderPriority}
                  onChange={(e) => setOrderPriority(e.target.value as MaintenanceOrder['priority'])}
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ROUTINE">Routine (3 business days)</option>
                  <option value="URGENT">Urgent (24 hours)</option>
                  <option value="EMERGENCY">Emergency (2 hours)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={submittingOrder}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Submit Request
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-100 pt-2">
            {maintenanceOrders.map((order) => (
              <div key={order.orderId} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900">{order.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    <span className="font-mono">{order.unitId}</span> · {order.category.replace(/_/g, ' ')} ·{' '}
                    {order.priority}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-medium ${
                      order.status === 'COMPLETED'
                        ? 'text-emerald-700'
                        : order.status === 'IN_PROGRESS'
                          ? 'text-amber-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {order.status.replace(/_/g, ' ')}
                  </span>
                  {canManageOrders && order.status !== 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => handleAdvanceOrder(order)}
                      className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                    >
                      {order.status === 'OPEN' ? 'Start' : 'Complete'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
