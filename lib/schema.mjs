export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS bdms (
  bdm_code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  raw_territory TEXT NOT NULL,
  territory TEXT NOT NULL,
  phone TEXT,
  joined_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outlets (
  outlet_code TEXT PRIMARY KEY,
  outlet_name TEXT,
  display_name TEXT NOT NULL,
  outlet_type TEXT NOT NULL,
  raw_town TEXT NOT NULL,
  town TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  phone TEXT,
  onboarded_date TEXT NOT NULL,
  credit_days INTEGER,
  credit_label TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  raw_status TEXT NOT NULL,
  status TEXT NOT NULL,
  shared_phone_flag INTEGER NOT NULL DEFAULT 0,
  possible_branch_note TEXT,
  has_close_neighbor INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS outlet_bdm_links (
  outlet_code TEXT NOT NULL,
  bdm_code TEXT NOT NULL,
  is_territory_match INTEGER NOT NULL DEFAULT 0,
  historical_visit_count INTEGER NOT NULL DEFAULT 0,
  last_historical_visit_date TEXT,
  PRIMARY KEY (outlet_code, bdm_code),
  FOREIGN KEY (outlet_code) REFERENCES outlets(outlet_code),
  FOREIGN KEY (bdm_code) REFERENCES bdms(bdm_code)
);

CREATE TABLE IF NOT EXISTS billing_monthly (
  outlet_code TEXT NOT NULL,
  month TEXT NOT NULL,
  units INTEGER NOT NULL,
  value INTEGER NOT NULL,
  asp REAL,
  PRIMARY KEY (outlet_code, month),
  FOREIGN KEY (outlet_code) REFERENCES outlets(outlet_code)
);

CREATE TABLE IF NOT EXISTS visits (
  visit_id TEXT PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('csv_import', 'live_checkin')),
  visit_status TEXT NOT NULL CHECK (visit_status IN ('completed', 'in_progress')),
  bdm_code TEXT NOT NULL,
  outlet_code TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  check_in_time TEXT,
  check_out_time TEXT,
  duration_mins INTEGER,
  purpose TEXT NOT NULL,
  remarks TEXT,
  notes TEXT,
  issues_flagged TEXT,
  payment_collected INTEGER,
  next_order_units INTEGER,
  next_order_value INTEGER,
  checkin_lat REAL,
  checkin_lng REAL,
  checkin_accuracy_m REAL,
  distance_to_outlet_m REAL,
  nearby_candidates_json TEXT,
  explicit_outlet_confirmed INTEGER NOT NULL DEFAULT 0,
  gps_verification_status TEXT NOT NULL,
  anomaly_flags TEXT NOT NULL DEFAULT '[]',
  FOREIGN KEY (bdm_code) REFERENCES bdms(bdm_code),
  FOREIGN KEY (outlet_code) REFERENCES outlets(outlet_code)
);

CREATE TABLE IF NOT EXISTS visit_checklist_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id TEXT NOT NULL,
  question_key TEXT NOT NULL,
  question_text TEXT NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0,
  response_note TEXT,
  FOREIGN KEY (visit_id) REFERENCES visits(visit_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS beat_plan_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bdm_code TEXT NOT NULL,
  outlet_code TEXT NOT NULL,
  plan_date TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'completed', 'skipped')),
  UNIQUE (bdm_code, outlet_code, plan_date),
  FOREIGN KEY (bdm_code) REFERENCES bdms(bdm_code),
  FOREIGN KEY (outlet_code) REFERENCES outlets(outlet_code)
);

CREATE TABLE IF NOT EXISTS import_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_outlets_town ON outlets(town);
CREATE INDEX IF NOT EXISTS idx_outlets_type ON outlets(outlet_type);
CREATE INDEX IF NOT EXISTS idx_billing_month ON billing_monthly(month);
CREATE INDEX IF NOT EXISTS idx_visits_bdm_date ON visits(bdm_code, visit_date);
CREATE INDEX IF NOT EXISTS idx_visits_outlet_date ON visits(outlet_code, visit_date);
CREATE INDEX IF NOT EXISTS idx_visits_source ON visits(source);
CREATE INDEX IF NOT EXISTS idx_beat_plan_bdm_date ON beat_plan_items(bdm_code, plan_date);
`;
