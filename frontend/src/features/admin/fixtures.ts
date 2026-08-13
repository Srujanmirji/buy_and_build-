export interface AdminMetrics {
  pendingModerationCount: number;
  pendingKycCount: number;
  activeListingsCount: number;
  monthlyRevenuePaise: number;
}

export interface ModerationItem {
  id: string;
  type: 'property' | 'service';
  title: string;
  sellerName: string;
  locality: string;
  city?: string;
  category?: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected' | 'flagged';
  details: string;
  /** Referral code quoted by the poster on this listing. */
  referralCode?: string;
  /** The account that posted it — the new-vs-existing test runs on this. */
  postedByUserId?: string;
  /**
   * The poster's own referral code, when the poster is themselves an agent.
   * Needed so approval can refuse to pay an agent for their own listing.
   */
  postedByAgentCode?: string;
}

export interface KycSubmission {
  id: string;
  sellerId: string;
  sellerName: string;
  phone: string;
  aadhaarLast4: string;
  panNumber: string;
  status: 'pending' | 'verified' | 'rejected';
  submittedAt: string;
  businessType: string;
}

export interface LocalityItem {
  id: string;
  name: string;
  zone?: string;
  pincode: string;
  city?: string;
  activeProperties?: number;
  activeServices?: number;
  activeDepots?: number;
  activeListingsCount?: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  targetId: string;
  ipAddress: string;
}

export type AuditLogItem = AuditLogEntry;

export const mockAdminMetrics: AdminMetrics = {
  pendingModerationCount: 14,
  pendingKycCount: 6,
  activeListingsCount: 382,
  monthlyRevenuePaise: 4850000, // ₹48,500
};

export const mockModerationQueue: ModerationItem[] = [
  {
    id: 'mod-01',
    type: 'property',
    title: '3BHK Villa in Shirur Park',
    sellerName: 'Ramesh Kulkarni',
    locality: 'Shirur Park',
    submittedAt: '2026-08-04T14:30:00Z',
    status: 'pending',
    details: '2400 sq.ft plot, North facing, G+1 independent floor.',
    referralCode: 'BNB-RAJ-8412',
    postedByUserId: 'user-referred-1',
  },
  {
    id: 'mod-02',
    type: 'service',
    title: 'Anand Electrical Solutions',
    sellerName: 'Anand Patil',
    locality: 'Vidyanagar',
    submittedAt: '2026-08-04T16:15:00Z',
    status: 'pending',
    details: 'Commercial electrical wiring & solar inverter setup.',
    referralCode: 'BNB-RAJ-8412',
    postedByUserId: 'user-agent-rajesh',
    // The agent's own account — must not pay out.
    postedByAgentCode: 'BNB-RAJ-8412',
  },
  {
    id: 'mod-03',
    type: 'property',
    title: 'Commercial Shop in Gokul Road',
    sellerName: 'Mahesh Joshi',
    locality: 'Gokul Road',
    submittedAt: '2026-08-05T08:00:00Z',
    status: 'pending',
    details: '450 sq.ft prime roadside commercial space.',
  },
  {
    id: 'mod-04',
    type: 'service',
    title: 'Karnataka Civil Contractors',
    sellerName: 'Suresh Hegde',
    locality: 'Keshwapur',
    submittedAt: '2026-08-05T09:45:00Z',
    status: 'pending',
    details: 'Turnkey residential house construction & masonry.',
  },
];

export const mockKycQueue: KycSubmission[] = [
  {
    id: 'kyc-101',
    sellerId: 'usr-881',
    sellerName: 'Siddharth Deshpande',
    phone: '+91 98450 11223',
    aadhaarLast4: '4829',
    panNumber: 'ABCDE1234F',
    status: 'pending',
    submittedAt: '2026-08-04T11:20:00Z',
    businessType: 'Material Supplier / Depot Owner',
  },
  {
    id: 'kyc-102',
    sellerId: 'usr-882',
    sellerName: 'Priya Dharwadkar',
    phone: '+91 98801 33445',
    aadhaarLast4: '9102',
    panNumber: 'FGHIJ5678K',
    status: 'pending',
    submittedAt: '2026-08-04T15:40:00Z',
    businessType: 'Registered Property Developer',
  },
  {
    id: 'kyc-103',
    sellerId: 'usr-883',
    sellerName: 'Basavaraj Hiremath',
    phone: '+91 97412 66778',
    aadhaarLast4: '3341',
    panNumber: 'LMNOP9012Q',
    status: 'pending',
    submittedAt: '2026-08-05T07:10:00Z',
    businessType: 'Licensed Plumbing Trade Partner',
  },
];

export const mockLocalities: LocalityItem[] = [
  {
    id: 'loc-01',
    name: 'Vidyanagar',
    zone: 'Hubballi North',
    pincode: '580021',
    activeProperties: 84,
    activeServices: 42,
    activeDepots: 12,
  },
  {
    id: 'loc-02',
    name: 'Gokul Road',
    zone: 'Hubballi West',
    pincode: '580030',
    activeProperties: 62,
    activeServices: 35,
    activeDepots: 18,
  },
  {
    id: 'loc-03',
    name: 'Keshwapur',
    zone: 'Hubballi East',
    pincode: '580023',
    activeProperties: 51,
    activeServices: 29,
    activeDepots: 8,
  },
  {
    id: 'loc-04',
    name: 'Shirur Park',
    zone: 'Hubballi Central',
    pincode: '580031',
    activeProperties: 48,
    activeServices: 19,
    activeDepots: 5,
  },
  {
    id: 'loc-05',
    name: 'Hosur',
    zone: 'Hubballi South',
    pincode: '580029',
    activeProperties: 39,
    activeServices: 22,
    activeDepots: 7,
  },
  {
    id: 'loc-06',
    name: 'Rayapur',
    zone: 'Dharwad Industrial Belt',
    pincode: '580009',
    activeProperties: 25,
    activeServices: 16,
    activeDepots: 14,
  },
];

export const mockAuditLogs: AuditLogEntry[] = [
  {
    id: 'aud-901',
    timestamp: '2026-08-05T06:30:12Z',
    actor: 'Admin System',
    role: 'System',
    action: 'LEAD_REVEAL_QUOTA_RESET',
    targetId: 'usr-all',
    ipAddress: '127.0.0.1',
  },
  {
    id: 'aud-902',
    timestamp: '2026-08-05T05:12:44Z',
    actor: 'Moderator Alpha',
    role: 'Admin',
    action: 'LISTING_APPROVED',
    targetId: 'prop-102',
    ipAddress: '10.0.4.19',
  },
  {
    id: 'aud-903',
    timestamp: '2026-08-04T18:05:01Z',
    actor: 'Moderator Beta',
    role: 'Admin',
    action: 'SELLER_KYC_VERIFIED',
    targetId: 'usr-880',
    ipAddress: '10.0.4.22',
  },
  {
    id: 'aud-904',
    timestamp: '2026-08-04T12:20:30Z',
    actor: 'Moderator Alpha',
    role: 'Admin',
    action: 'LISTING_REJECTED',
    targetId: 'prop-99',
    ipAddress: '10.0.4.19',
  },
];
