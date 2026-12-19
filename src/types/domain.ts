export type LivestockGroup = 'avian' | 'ruminant' | 'monogastric';

export type UserRoleCode =
  | 'owner'
  | 'administrator'
  | 'manager'
  | 'operator'
  | 'technical_staff'
  | 'viewer';

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';

export type SyncOperationType = 'create' | 'update' | 'delete';

export type PopulationEventType =
  | 'initial'
  | 'addition'
  | 'birth'
  | 'mortality'
  | 'cull'
  | 'sale'
  | 'transfer_out'
  | 'transfer_in';

export type HousingType =
  | 'open_house'
  | 'closed_house'
  | 'battery_cage'
  | 'postal_litter'
  | 'individual_stall'
  | 'colony_pen'
  | 'paddock'
  | 'quarantine'
  | 'maternity_pen'
  | 'hutch'
  | 'other';

export type HousingStatus = 'active' | 'maintenance' | 'quarantine' | 'resting' | 'inactive';

export type GroupClassification =
  | 'batch'
  | 'indukan'
  | 'pejantan'
  | 'pembibitan'
  | 'anakan'
  | 'pembesaran'
  | 'penggemukan'
  | 'siap_jual'
  | 'afkir'
  | 'laktasi'
  | 'kering_kandang';

export type AnimalProductionStage =
  | 'pedet'
  | 'anakan'
  | 'pembesaran'
  | 'penggemukan'
  | 'dara'
  | 'indukan'
  | 'laktasi'
  | 'kering'
  | 'pejantan'
  | 'pembibitan'
  | 'siap_jual'
  | 'afkir';

export type InventoryItemCategory =
  | 'raw_feed'
  | 'finished_feed'
  | 'medicine'
  | 'vaccine'
  | 'vitamin'
  | 'equipment'
  | 'barn_supplies';

export type InventoryTransactionType =
  | 'initial_stock'
  | 'in_purchase'
  | 'out_usage'
  | 'out_other'
  | 'transfer_mutation'
  | 'adjustment_plus'
  | 'adjustment_minus';

export type FeedMaterialCategory =
  | 'hijauan'
  | 'rumput'
  | 'leguminosa'
  | 'silase'
  | 'hay'
  | 'konsentrat'
  | 'biji_bijian'
  | 'sumber_protein'
  | 'pakan_jadi'
  | 'mineral'
  | 'suplemen'
  | 'lainnya';

export type OutputUnitType = 'live_weight_kg' | 'eggs_butir' | 'milk_liter' | 'head_ekor';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  preferred_timezone: string;
  preferred_language: string;
  default_farm_id: string | null;
}

export interface FarmSummary {
  id: string;
  code: string;
  name: string;
  owner_name: string;
  owner_user_id: string | null;
  address: string;
  province: string;
  regency_city: string;
  district: string;
  village: string;
  contact_phone: string | null;
  area_sqm: number | null;
  is_active: boolean;
  is_demo: boolean;
  role_code?: UserRoleCode;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceSetupIssue {
  kind: 'supabase_schema_missing' | 'supabase_roles_missing' | 'no_active_farm';
  detail: string;
}

export interface SessionContext {
  user: UserProfile;
  activeFarm: FarmSummary | null;
  farms: Array<FarmSummary & { role_code: UserRoleCode }>;
  activeRole: UserRoleCode | null;
  backendMode: 'supabase_cloud' | 'local_postgres_demo';
  setupIssue?: WorkspaceSetupIssue | null;
}

export interface SpeciesRecord {
  id: string;
  code: string;
  name: string;
  scientific_name: string | null;
  livestock_group: LivestockGroup;
  primary_tracking_mode: 'group' | 'individual' | 'hybrid';
  supports_egg_production: boolean;
  supports_milk_production: boolean;
  supports_individual_reproduction: boolean;
  default_gestation_days: number | null;
}

export interface BreedRecord {
  id: string;
  species_id: string;
  code: string;
  name: string;
  origin: string | null;
}

export interface FarmLocationRecord {
  id: string;
  farm_id: string;
  code: string;
  name: string;
  location_type: 'housing_zone' | 'quarantine_area' | 'feed_storage' | 'medicine_storage' | 'production_unit' | 'general';
  description: string | null;
  area_sqm: number | null;
  is_active: boolean;
  version: number;
}

export interface HousingUnitRecord {
  id: string;
  farm_id: string;
  location_id: string | null;
  location_name?: string | null;
  code: string;
  name: string;
  housing_type: HousingType;
  capacity: number;
  occupied_count?: number;
  occupancy_pct?: number;
  status: HousingStatus;
  allowed_livestock_groups: LivestockGroup[];
  notes: string | null;
  is_demo: boolean;
  version: number;
}

export interface AnimalGroupRecord {
  id: string;
  farm_id: string;
  species_id: string;
  species_code?: string;
  species_name?: string;
  livestock_group?: LivestockGroup;
  breed_id: string | null;
  breed_name?: string | null;
  cycle_id: string | null;
  cycle_name?: string | null;
  housing_unit_id: string | null;
  housing_name?: string | null;
  code: string;
  name: string;
  group_classification: GroupClassification;
  origin_source: string | null;
  supplier_name: string | null;
  entry_date: string;
  initial_age_days: number;
  initial_population: number;
  current_population: number;
  initial_avg_weight_kg: number | null;
  seed_unit_price: number | null;
  target_harvest_date: string | null;
  target_harvest_weight_kg: number | null;
  status: 'active' | 'harvested' | 'closed' | 'quarantine';
  notes: string | null;
  is_demo: boolean;
  version: number;
  updated_at?: string;
}

export interface AnimalRecord {
  id: string;
  farm_id: string;
  species_id: string;
  species_code?: string;
  species_name?: string;
  livestock_group?: LivestockGroup;
  breed_id: string | null;
  breed_name?: string | null;
  group_id: string | null;
  group_name?: string | null;
  cycle_id: string | null;
  housing_unit_id: string | null;
  housing_name?: string | null;
  animal_code: string;
  ear_tag: string | null;
  name: string | null;
  sex: 'male' | 'female';
  birth_date: string | null;
  entry_date: string;
  origin_type: 'birth' | 'purchase' | 'grant' | 'transfer';
  origin_source: string | null;
  initial_weight_kg: number | null;
  current_weight_kg: number | null;
  color_markings: string | null;
  photo_url: string | null;
  dam_id: string | null;
  dam_code: string | null;
  sire_id: string | null;
  sire_code: string | null;
  production_stage: AnimalProductionStage;
  status: 'active' | 'sold' | 'deceased' | 'culled' | 'transferred_out' | 'quarantine';
  purchase_price: number | null;
  notes: string | null;
  is_demo: boolean;
  version: number;
  updated_at?: string;
}

export interface CalculationResult<TValue = number | null> {
  value: TValue;
  unit: string;
  periodStart: string | null;
  periodEnd: string | null;
  formula: string;
  method: string;
  inputs: Record<string, number | string | boolean | null>;
  isComplete: boolean;
  warnings: string[];
}

export interface OfflineMutationItem {
  id: string;
  idempotency_key: string;
  local_timestamp: string;
  server_timestamp: string | null;
  user_id: string;
  farm_id: string;
  entity_type:
    | 'population_events'
    | 'weight_records'
    | 'feed_records'
    | 'health_records'
    | 'production_records'
    | 'tasks';
  entity_id: string;
  operation_type: SyncOperationType;
  base_version: number;
  payload: Record<string, unknown>;
  sync_status: SyncStatus;
  retry_count: number;
  error_message: string | null;
  conflict_id: string | null;
}

export interface SyncConflictRecord {
  id: string;
  farm_id: string;
  user_id: string | null;
  mutation_id: string;
  idempotency_key: string;
  entity_type: string;
  entity_id: string;
  operation_type: SyncOperationType;
  client_base_version: number;
  server_current_version: number;
  client_payload: Record<string, unknown>;
  server_snapshot: Record<string, unknown>;
  client_timestamp: string;
  detected_at: string;
  resolution_status: 'unresolved' | 'accepted_client' | 'kept_server' | 'merged';
  resolution_notes: string | null;
}
