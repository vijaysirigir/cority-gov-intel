// Default targeting. The Supabase `settings` row overrides keywords/NAICS at runtime.

export const ENV_NAICS = ['541620', '541690', '562910', '621999', '541380'];
export const SOFTWARE_NAICS = ['511210', '541511', '541512', '541513', '541519'];

export const KEYWORDS = [
  // Environment
  'environmental', 'environmental management system', 'emissions', 'air quality',
  'greenhouse gas', 'sustainability', 'esg', 'hazardous material', 'hazmat',
  'waste management', 'remediation', 'spill', 'stormwater', 'environmental compliance',
  // Health
  'occupational health', 'industrial hygiene', 'medical surveillance',
  'health surveillance', 'exposure monitoring', 'ergonomics',
  // Safety
  'safety management', 'occupational safety', 'incident management',
  'health and safety', 'ehs', 'environment health and safety', 'safety software',
  'safety data sheet', 'sds', 'risk management software',
  // Quality
  'quality management', 'quality assurance', 'iso 9001', 'nonconformance',
  'corrective action', 'capa', 'audit management', 'compliance management'
];

export const ALLOWED_NOTICE_TYPES = [
  'Solicitation', 'Combined Synopsis/Solicitation', 'Presolicitation',
  'Sources Sought', 'Special Notice', 'Award Notice'
];

export const DEFAULTS = {
  lookback_days: 1,
  recipients: '',
  mode: 'send',     // Vercel has no Gmail drafts → 'send' (via Resend) or 'off'
  top_n: 5,
  max_pages_per_naics: 5
};

export const API_BASE = 'https://api.sam.gov/opportunities/v2/search';
