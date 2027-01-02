CREATE TABLE IF NOT EXISTS branches (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, name_ta TEXT, address TEXT, phone TEXT, is_main INTEGER NOT NULL DEFAULT 0, default_print_size TEXT NOT NULL DEFAULT 'A4', is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now','+330 minutes')));
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER REFERENCES branches(id), name TEXT NOT NULL, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'manager' CHECK (role IN ('admin','manager')), is_active INTEGER NOT NULL DEFAULT 1, last_login_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now','+330 minutes')), updated_at TEXT NOT NULL DEFAULT (datetime('now','+330 minutes')));
CREATE TABLE IF NOT EXISTS login_attempts (username TEXT NOT NULL, ip_address TEXT NOT NULL, attempted_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_login ON login_attempts (username, ip_address, attempted_at);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, ip_address TEXT, user_agent TEXT, last_activity INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY AUTOINCREMENT, aqg_no TEXT NOT NULL UNIQUE, name TEXT NOT NULL, occupation TEXT, dob TEXT, address TEXT, mobile TEXT NOT NULL, email TEXT, id_proof_type TEXT, id_proof_number TEXT, address_proof_type TEXT, address_proof_number TEXT, photo_path TEXT, customer_photo_path TEXT, jewellery_photo_path TEXT, home_branch_id INTEGER REFERENCES branches(id), created_by INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_customers_mobile ON customers (mobile);
CREATE INDEX IF NOT EXISTS idx_customers_created ON customers (created_at);
CREATE TABLE IF NOT EXISTS customer_counters (id INTEGER PRIMARY KEY, last_number INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS bills (id INTEGER PRIMARY KEY AUTOINCREMENT, uuid TEXT NOT NULL UNIQUE, bill_no TEXT NOT NULL, branch_id INTEGER NOT NULL REFERENCES branches(id), customer_id INTEGER NOT NULL REFERENCES customers(id), bill_date TEXT NOT NULL, id_proof_type TEXT, id_proof_number TEXT, address_proof_type TEXT, address_proof_number TEXT, photo_path TEXT, customer_photo_path TEXT, jewellery_photo_path TEXT, nominee_name TEXT, nominee_relation TEXT, nominee_phone TEXT, nominee_address TEXT, total_gross_weight REAL NOT NULL DEFAULT 0, total_stone_weight REAL NOT NULL DEFAULT 0, total_net_weight REAL NOT NULL DEFAULT 0, calculated_total REAL NOT NULL DEFAULT 0, final_amount REAL NOT NULL DEFAULT 0, amount_edited INTEGER NOT NULL DEFAULT 0, amount_edited_by INTEGER, amount_edited_at TEXT, amount_words TEXT, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')), cancel_reason TEXT, cancelled_by INTEGER, cancelled_at TEXT, created_by INTEGER NOT NULL, device_id TEXT, created_offline INTEGER NOT NULL DEFAULT 0, offline_created_at TEXT, synced_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (branch_id, bill_no));
CREATE INDEX IF NOT EXISTS idx_bills_date ON bills (bill_date);
CREATE INDEX IF NOT EXISTS idx_bills_customer ON bills (customer_id);
CREATE TABLE IF NOT EXISTS bill_counters (branch_id INTEGER PRIMARY KEY REFERENCES branches(id) ON DELETE CASCADE, last_number INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS bill_items (id INTEGER PRIMARY KEY AUTOINCREMENT, bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE, sort_order INTEGER NOT NULL DEFAULT 0, description TEXT NOT NULL, purity TEXT NOT NULL CHECK (purity IN ('24K','22K','20K','18K')), hallmark INTEGER NOT NULL DEFAULT 0, gross_weight REAL NOT NULL, stone_weight REAL NOT NULL DEFAULT 0, net_weight REAL NOT NULL, rate_per_gram REAL NOT NULL, amount REAL NOT NULL);
CREATE INDEX IF NOT EXISTS idx_items_bill ON bill_items (bill_id);
CREATE TABLE IF NOT EXISTS bill_amount_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE, old_amount REAL NOT NULL, new_amount REAL NOT NULL, changed_by INTEGER NOT NULL, changed_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS customer_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, bill_id INTEGER, photo_type TEXT NOT NULL CHECK (photo_type IN ('customer','jewellery')), photo_path TEXT NOT NULL, created_by INTEGER, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_photos_customer ON customer_photos (customer_id);
CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT, details TEXT, ip_address TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL DEFAULT 0, setting_key TEXT NOT NULL, setting_value TEXT, updated_by INTEGER, updated_at TEXT NOT NULL DEFAULT (datetime('now','+330 minutes')), UNIQUE (branch_id, setting_key));
CREATE TABLE IF NOT EXISTS gold_rates (id INTEGER PRIMARY KEY AUTOINCREMENT, rate_date TEXT NOT NULL, purity TEXT NOT NULL CHECK (purity IN ('24K','22K','20K','18K')), rate_per_gram REAL NOT NULL, updated_by INTEGER, updated_at TEXT NOT NULL, UNIQUE (rate_date, purity));
CREATE TABLE IF NOT EXISTS enquiries (id INTEGER PRIMARY KEY AUTOINCREMENT, mobile TEXT NOT NULL, purity TEXT NOT NULL CHECK (purity IN ('24K','22K','20K','18K')), grams REAL NOT NULL, rate_per_gram REAL NOT NULL, estimated_amount REAL NOT NULL, ip_address TEXT, status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS enquiry_rate_limit (ip_address TEXT PRIMARY KEY, attempts INTEGER NOT NULL, window_started_at INTEGER NOT NULL);
INSERT OR IGNORE INTO branches (code, name, name_ta, address, phone, is_main, default_print_size) VALUES
('KDN', 'Kadaiyanallur', 'கடையநல்லூர்', '21F/4A புதுமனை வடக்கு தெரு, கடையநல்லூர் - 627751', '93421 83447', 1, 'A4'),
('SKV', 'Sankarankovil', 'சங்கரன்கோவில்', 'Sankarankovil', '82202 59345', 0, 'A5'),
('ALG', 'Alangulam', 'ஆலங்குளம்', 'Alangulam', '82202 59345', 0, 'A5'),
('SRD', 'Surandai', 'சுரண்டை', 'Surandai', '82202 59345', 0, 'A5');
INSERT OR IGNORE INTO bill_counters (branch_id, last_number) SELECT id, 0 FROM branches;
INSERT OR IGNORE INTO customer_counters (id, last_number) VALUES (1, 0);
INSERT OR IGNORE INTO users (name, username, role) VALUES ('Head Office Admin', 'admin', 'admin');
INSERT OR IGNORE INTO settings (branch_id, setting_key, setting_value) VALUES
(0, 'company_name', 'Al Qiyamah Gold Private Limited'),
(0, 'company_name_ta', 'அல்கியாமா கோல்டு பிரைவேட் லிமிடெட்'),
(0, 'company_tagline', 'Trust is our treasure'),
(0, 'company_cin', 'U52599TN2022PTC153127'),
(0, 'company_phones', '93421 83447, 82202 59345'),
(0, 'head_office_address', '21F/4A புதுமனை வடக்கு தெரு, கடையநல்லூர் - 627751'),
(0, 'terms_text', '1. நகையை விற்க விரும்புபவர் அவருடைய சொந்த நகைகளை மட்டும் விற்க வேண்டும். விற்க விரும்பும் நகையின் மீது யாராவது சொந்தம் கொண்டாடினாலோ, அதன்உரிமை பற்றி ஏதாவது கேள்வி எழுந்தானோ, அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகை விற்பவர் முழு பொறுப்பு
2. விற்கப்பட்ட நகை திருட்டு நகை அல்லது கையாடல் செய்த நகை என்று தெரியவந்தால், அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகையை விற்பவரை சேரும். நிறுவனத்திற்க்கு அதற்கும் எந்தவித சம்பந்தமும் இல்லை. இதனால் நிறுவனத்திற்கு ஏற்படும் நஷ்டத்தையும், இழப்பீடு தொகையையும் நகை விற்பவர் தான் செலுத்த வேண்டும்.
3. விற்கப்படும் நகையின் தரத்தை சரிபார்க்க முழு உரிமையும் நிறுவனத்திற்கு உண்டு.
4. தனியார் / அரசு வங்கிகளில் உள்ள அடகு நகையை மீட்க பண உதவி நிறுவனத்தால் செய்து தரப்படும். அதற்கான சர்வீஸ் சார்ஜ் நிறுவனத்தின் விதிமுறைக்கு உட்பட்டு வசூல் செய்யப்படும். அதற்கான உரிய நகல்களை நிறுவனத்தில் சமர்பித்து பண உதவியை நிறுவனத்தின் விதிமுறைகளின் கீழ் பெற்றுக் கொள்ளலாம்.
5. பண உதவி பெற்று மறு அடகு வைக்க விரும்புபவர்கள், அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகை உரிமையாளரைச் சாரும்.
6. விற்கப்பட்ட பின்பு தங்க ஆபரணத்தில் மீது எந்த உரிமையும், விற்ற நபருக்கு இல்லை என்பதையும் அதற்கு பின் அந்த தங்க நகையின் மீது அனைத்து உரிமையும் நிறுவனத்திற்கு உண்டு என்பதையும் விற்கப்பட்ட நகை திரும்ப கிடைக்காது. என்பதையும் விற்க விரும்பும் நபர் புரிந்து கொள்ள வேண்டும்.
7. அரசு அனுமதி பெற்று CIN எண் மூலம் நிறுவனம் செயல்படுவதால், விற்கப்பட்ட நகைகள் விபரங்களை அதற்கு உண்டான நகல்கள் அனைத்தும் சேகரித்து முறையாக அரசுக்கு அனுப்பி, பாதுகாக்கப்படுவதால் நிறுவனம் கேட்கும் நகல்கள் மற்றும் விவரங்கள் தெளிவாக வழங்கப்பட வேண்டும்.
8. விற்பனை நகை பற்றிய ஒழுங்கு முறை சட்ட திட்டங்களை நிறுவனத்தின் கிளைகளின் அறிவிப்பு பலகையிலும் மற்றும் நிறுவனத்தின் இணையதளத்தின் வாயிலாக அறியலாம்.
9. நகை விற்க விரும்புவர், ஏதேனும் புகார் இருப்பின் நிறுவனத்தின் கிளை மேலாளரை அனுகவும், மண்டல மேலாளரை தீர்க்கப்படாத பட்சத்தில் புகார், மனுவை, அல்கியாமா கோல்டு பிரைவேட் லிமிடெட், 21F/4A புதுமனை வடக்கு தெரு, கடையநல்லூர் - 627751 என்ற முகவரிக்கு அனுப்பவும்.
10. தகவல்களை பயன்படுத்தும் மற்றும் பகிர்வதற்கான ஒப்பந்தம் : நகையை விற்பவரின் நகல் படிவங்களில் அளித்துள்ள தகவல்கள் விளம்பரம், மார்க்கெட்டிங் மற்றும் கிராஸ் சொல்லி நடவடிக்கைகளுக்கு பயன்படுத்தி கொள்ளவும், எனது பதிவு செய்துள்ள மொபைல் எண்ணுக்கும், மின்னஞ்சலுக்கும் அல்லது வசிப்பிட முகவரிக்கும் புதிய திட்டங்கள் மற்றும் சேவைகள் தொடர்பான தகவல்களை பரிமாறிடவும் அல்கியாமா கோல்டு நிறுவனத்திற்கும் மற்றும் அதன் சார்பு நிறுவனத்துக்கும் (அவற்றின் முகவரிகள் பிரதிநிதிகள் உட்பட) அதிகாரம் அளிக்க தேவை.'),
(0, 'id_proof_types', 'Aadhaar,Voter ID,Driving Licence,Passport,PAN Card'),
(0, 'address_proof_types', 'Aadhaar,Voter ID,Ration Card,Electricity Bill,Passport');
