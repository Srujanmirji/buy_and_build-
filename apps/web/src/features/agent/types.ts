export type AgentType =
  | 'independent_agent'
  | 'agency_owner'
  | 'agency_team_member'
  | 'property_consultant'
  | 'developer_representative'
  | 'builder_representative';

export type ApplicationStatus =
  | 'not_started'
  | 'draft'
  | 'submitted'
  | 'identity_review'
  | 'professional_review'
  | 'more_info_required'
  | 'approved'
  | 'rejected'
  | 'temporarily_suspended'
  | 'reverification_required';
