export interface AuditActionMeta {
  label: string;
  category: 'users' | 'sellers' | 'finance' | 'moderation' | 'catalogue' | 'settings';
}

export const AUDIT_ACTION_META: Record<string, AuditActionMeta> = {
  // Users, staff roles & access
  'user.disabled': { label: 'Account disabled', category: 'users' },
  'user.restored': { label: 'Account restored', category: 'users' },
  'user.blocked': { label: 'Marketplace block applied', category: 'users' },
  'user.unblocked': { label: 'Marketplace block removed', category: 'users' },
  'user.staff_roles_updated': { label: 'Staff roles updated', category: 'users' },
  'user.verifier.granted': { label: 'Verifier access granted', category: 'users' },
  'user.verifier.revoked': { label: 'Verifier access revoked', category: 'users' },
  'user.driver.granted': { label: 'Driver role granted', category: 'users' },
  'user.driver.revoked': { label: 'Driver role revoked', category: 'users' },

  // Sellers & KYC
  'seller.application.approved': { label: 'Seller KYC approved', category: 'sellers' },
  'seller.application.rejected': { label: 'Seller KYC rejected', category: 'sellers' },
  'seller.application.more_info_required': { label: 'Seller KYC info requested', category: 'sellers' },
  'seller.application.list_viewed': { label: 'Seller KYC queue viewed', category: 'sellers' },
  'seller.application.document_viewed': { label: 'Seller KYC document viewed', category: 'sellers' },
  'seller.commission_updated': { label: 'Seller commission updated', category: 'sellers' },
  'seller.suspended': { label: 'Seller suspended', category: 'sellers' },
  'seller.reactivated': { label: 'Seller reactivated', category: 'sellers' },

  // Agents & Referrals
  'agent.application.approved': { label: 'Agent KYC approved', category: 'sellers' },
  'agent.application.rejected': { label: 'Agent KYC rejected', category: 'sellers' },
  'agent.application.list_viewed': { label: 'Agent KYC queue viewed', category: 'sellers' },
  'agent.application.document_viewed': { label: 'Agent KYC document viewed', category: 'sellers' },
  'agent_application.designation_granted': { label: 'Checked by Buy N Build badge granted', category: 'moderation' },
  'agent_application.designation_revoked': { label: 'Checked by Buy N Build badge revoked', category: 'moderation' },
  'agent.rera_verified': { label: 'Agent RERA verified', category: 'sellers' },
  'agent.removed': { label: 'Referral agent removed', category: 'finance' },
  'agent.redemption_blocked': { label: 'Agent redemption blocked', category: 'finance' },
  'agent.redemption_unblocked': { label: 'Agent redemption unblocked', category: 'finance' },
  'withdrawal.paid': { label: 'Paid a withdrawal', category: 'finance' },
  'withdrawal.settled': { label: 'Referral withdrawal paid', category: 'finance' },
  'withdrawal.rejected': { label: 'Rejected a withdrawal', category: 'finance' },
  'withdrawal.payout_account_viewed': { label: 'Agent bank account decrypted', category: 'finance' },
  'referral.settings.changed': { label: 'Changed referral settings', category: 'settings' },
  'referral.agent.changed': { label: 'Changed an agent', category: 'finance' },
  'listing.kept': { label: 'Kept a listing after review', category: 'moderation' },

  // Money, Payouts, Refunds & Revenue
  'order.refunded': { label: 'Order refunded', category: 'finance' },
  'unapplied_payment.refunded': { label: 'Unapplied payment refunded', category: 'finance' },
  'unapplied_payment.resolved': { label: 'Unapplied payment resolved', category: 'finance' },
  'payout.recorded': { label: 'Seller payout recorded', category: 'finance' },
  'payout.hold_days_changed': { label: 'Payout hold window changed', category: 'settings' },
  'revenue_sheet.exported': { label: 'Revenue sheet CSV exported', category: 'finance' },

  // Moderation, Listings, Projects & Support
  'listing.approved': { label: 'Listing approved', category: 'moderation' },
  'listing.rejected': { label: 'Listing rejected', category: 'moderation' },
  'listing.taken_down': { label: 'Listing taken down', category: 'moderation' },
  'listing.report_resolved': { label: 'Listing report resolved', category: 'moderation' },
  'project.approved': { label: 'Project approved', category: 'moderation' },
  'project.rejected': { label: 'Project rejected', category: 'moderation' },
  'project.changes_requested': { label: 'Project changes requested', category: 'moderation' },
  'project.rera_verified': { label: 'Project RERA verified', category: 'moderation' },
  'builder.verified': { label: 'Builder registration marked as seen', category: 'moderation' },
  'builder.unverified': { label: 'Builder registration no longer marked as seen', category: 'moderation' },
  'support.ticket.responded': { label: 'Support ticket updated', category: 'moderation' },

  // Catalogue, Deliveries & Ads
  'catalogue.product.saved': { label: 'Product saved', category: 'catalogue' },
  'catalogue.products_imported': { label: 'Products added from a sheet', category: 'catalogue' },
  'catalogue.products_visibility_set': { label: 'Products hidden or shown', category: 'catalogue' },
  'catalogue.product_photo_set': { label: 'Product photo added', category: 'catalogue' },
  'catalogue.product_details_bulk_set': { label: 'Product details sheet uploaded', category: 'catalogue' },
  'catalogue.gst.bulk_updated': { label: 'Bulk GST updated', category: 'catalogue' },
  'catalogue.category.saved': { label: 'Category saved', category: 'catalogue' },
  'catalogue.brand.saved': { label: 'Brand saved', category: 'catalogue' },
  'catalogue.brand.merged': { label: 'Brands merged', category: 'catalogue' },
  'delivery_area.updated': { label: 'Delivery area updated', category: 'catalogue' },
  'delivery_area.removed': { label: 'Delivery area removed', category: 'catalogue' },
  'ad.created': { label: 'Ad created', category: 'catalogue' },
  'ad.updated': { label: 'Ad updated', category: 'catalogue' },
  'ad.deleted': { label: 'Ad deleted', category: 'catalogue' },

  // Settings
  'ordering.settings.changed': { label: 'Online ordering turned on or off', category: 'settings' },
  'premium.settings.changed': { label: 'Premium & reveal settings changed', category: 'settings' },
};

export function auditActionLabel(action: string): string {
  const known = AUDIT_ACTION_META[action];
  if (known) return known.label;
  return action
    .replace(/[._]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** The start of the action names the API writes; `seller` covers `seller.` and `seller_application.`. */
export const AUDIT_ACTION_FILTERS = [
  { prefix: '', label: 'All actions' },
  { prefix: 'user.', label: 'Users & staff' },
  { prefix: 'seller', label: 'Sellers' },
  { prefix: 'agent_application.', label: 'Agent applications' },
  { prefix: 'kyc.', label: 'Identity documents opened' },
  { prefix: 'payouts.', label: 'Seller payouts' },
  { prefix: 'revenue_sheet.', label: 'Revenue exports' },
  { prefix: 'order.', label: 'Order refunds' },
  { prefix: 'unapplied_payment.', label: 'Unapplied payments' },
  { prefix: 'withdrawal.', label: 'Referral payouts' },
  { prefix: 'listing.', label: 'Listings' },
  { prefix: 'project.', label: 'Projects' },
  { prefix: 'support_ticket.', label: 'Support tickets' },
  { prefix: 'service.', label: 'Service catalogue & businesses' },
  { prefix: 'provider.', label: 'Service business checks & reports' },
  { prefix: 'catalogue.', label: 'Catalogue' },
  { prefix: 'delivery_area.', label: 'Delivery areas' },
  { prefix: 'premium.', label: 'Settings' },
  { prefix: 'ordering.', label: 'Online ordering' },
] as const;
