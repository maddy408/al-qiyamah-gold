USE al_qiyamah_gold;

-- Branches (Kadaiyanallur = main / head office)
INSERT INTO branches (code, name, name_ta, address, phone, is_main, default_print_size) VALUES
('KDN', 'Kadaiyanallur', 'கடையநல்லூர்', '21F/4A புதுமனை வடக்கு தெரு, கடையநல்லூர் - 627751', '93421 83447', 1, 'A4'),
('SKV', 'Sankarankovil', 'சங்கரன்கோவில்', 'Sankarankovil', '82202 59345', 0, 'A5'),
('ALG', 'Alangulam', 'ஆலங்குளம்', 'Alangulam', '82202 59345', 0, 'A5'),
('SRD', 'Surandai', 'சுரண்டை', 'Surandai', '82202 59345', 0, 'A5')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO bill_counters (branch_id, last_number)
SELECT id, 0 FROM branches
ON DUPLICATE KEY UPDATE last_number = last_number;

-- Users: 1 admin (head office) + 1 manager per branch
-- admin / admin123   (CHANGE THIS PASSWORD IMMEDIATELY AFTER FIRST LOGIN)
INSERT INTO users (branch_id, name, username, password_hash, role) VALUES
(NULL, 'Head Office Admin', 'admin', '$2y$10$bqAWyUOv09jBPz5JsU51IuHdKq36QHCi8DUoSAsHyhKp7cDTIC/c2', 'admin');

-- manager / manager123 (CHANGE THIS PASSWORD IMMEDIATELY AFTER FIRST LOGIN)
INSERT INTO users (branch_id, name, username, password_hash, role)
SELECT id, CONCAT(name, ' Manager'), CONCAT('mgr_', LOWER(code)), '$2y$10$v6ZI7QbE10ZjtBi0Equ6wuSUp/rVG8uuyzIsE4TTzQGfnDyZhJ.xK', 'manager'
FROM branches;

-- Default global settings
INSERT INTO settings (branch_id, setting_key, setting_value) VALUES
(NULL, 'company_name', 'Al Qiyamah Gold Private Limited'),
(NULL, 'company_name_ta', 'அல்கியாமா கோல்டு பிரைவேட் லிமிடெட்'),
(NULL, 'company_tagline', 'Trust is our treasure'),
(NULL, 'company_cin', 'U52599TN2022PTC153127'),
(NULL, 'company_phones', '93421 83447, 82202 59345'),
(NULL, 'head_office_address', '21F/4A புதுமனை வடக்கு தெரு, கடையநல்லூர் - 627751'),
(NULL, 'terms_text', '1. நகையை விற்க விரும்புபவர் அவருடைய சொந்த நகைகளை மட்டும் விற்க வேண்டும். விற்க விரும்பும் நகையின் மீது யாராவது சொந்தம் கொண்டாடினாலோ, அதன்உரிமை பற்றி ஏதாவது கேள்வி எழுந்தானோ, அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகை விற்பவர் முழு பொறுப்பு\n2. விற்கப்பட்ட நகை திருட்டு நகை அல்லது கையாடல் செய்த நகை என்று தெரியவந்தால், அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகையை விற்பவரை சேரும். நிறுவனத்திற்க்கு அதற்கும் எந்தவித சம்பந்தமும் இல்லை. இதனால் நிறுவனத்திற்கு ஏற்படும் நஷ்டத்தையும், இழப்பீடு தொகையையும் நகை விற்பவர் தான் செலுத்த வேண்டும்.\n3. விற்கப்படும் நகையின் தரத்தை சரிபார்க்க முழு உரிமையும் நிறுவனத்திற்கு உண்டு.\n4. தனியார் / அரசு வங்கிகளில் உள்ள அடகு நகையை மீட்க பண உதவி நிறுவனத்தால் செய்து தரப்படும். அதற்கான சர்வீஸ் சார்ஜ் நிறுவனத்தின் விதிமுறைக்கு உட்பட்டு வசூல் செய்யப்படும். அதற்கான உரிய நகல்களை நிறுவனத்தில் சமர்பித்து பண உதவியை நிறுவனத்தின் விதிமுறைகளின் கீழ் பெற்றுக் கொள்ளலாம்.\n5. பண உதவி பெற்று மறு அடகு வைக்க விரும்புபவர்கள், அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகை உரிமையாளரைச் சாரும்.\n6. விற்கப்பட்ட பின்பு தங்க ஆபரணத்தில் மீது எந்த உரிமையும், விற்ற நபருக்கு இல்லை என்பதையும் அதற்கு பின் அந்த தங்க நகையின் மீது அனைத்து உரிமையும் நிறுவனத்திற்கு உண்டு என்பதையும் விற்கப்பட்ட நகை திரும்ப கிடைக்காது. என்பதையும் விற்க விரும்பும் நபர் புரிந்து கொள்ள வேண்டும்.\n7. அரசு அனுமதி பெற்று CIN எண் மூலம் நிறுவனம் செயல்படுவதால், விற்கப்பட்ட நகைகள் விபரங்களை அதற்கு உண்டான நகல்கள் அனைத்தும் சேகரித்து முறையாக அரசுக்கு அனுப்பி, பாதுகாக்கப்படுவதால் நிறுவனம் கேட்கும் நகல்கள் மற்றும் விவரங்கள் தெளிவாக வழங்கப்பட வேண்டும்.\n8. விற்பனை நகை பற்றிய ஒழுங்கு முறை சட்ட திட்டங்களை நிறுவனத்தின் கிளைகளின் அறிவிப்பு பலகையிலும் மற்றும் நிறுவனத்தின் இணையதளத்தின் வாயிலாக அறியலாம்.\n9. நகை விற்க விரும்புவர், ஏதேனும் புகார் இருப்பின் நிறுவனத்தின் கிளை மேலாளரை அனுகவும், மண்டல மேலாளரை தீர்க்கப்படாத பட்சத்தில் புகார், மனுவை, அல்கியாமா கோல்டு பிரைவேட் லிமிடெட், 21F/4A புதுமனை வடக்கு தெரு, கடையநல்லூர் - 627751 என்ற முகவரிக்கு அனுப்பவும்.\n10. தகவல்களை பயன்படுத்தும் மற்றும் பகிர்வதற்கான ஒப்பந்தம் : நகையை விற்பவரின் நகல் படிவங்களில் அளித்துள்ள தகவல்கள் விளம்பரம், மார்க்கெட்டிங் மற்றும் கிராஸ் சொல்லி நடவடிக்கைகளுக்கு பயன்படுத்தி கொள்ளவும், எனது பதிவு செய்துள்ள மொபைல் எண்ணுக்கும், மின்னஞ்சலுக்கும் அல்லது வசிப்பிட முகவரிக்கும் புதிய திட்டங்கள் மற்றும் சேவைகள் தொடர்பான தகவல்களை பரிமாறிடவும் அல்கியாமா கோல்டு நிறுவனத்திற்கும் மற்றும் அதன் சார்பு நிறுவனத்துக்கும் (அவற்றின் முகவரிகள் பிரதிநிதிகள் உட்பட) அதிகாரம் அளிக்க தேவை.'),
(NULL, 'id_proof_types', 'Aadhaar,Voter ID,Driving Licence,Passport,PAN Card'),
(NULL, 'address_proof_types', 'Aadhaar,Voter ID,Ration Card,Electricity Bill,Passport');

-- Today's gold rates placeholder for public website (admin updates daily)
INSERT INTO gold_rates (rate_date, purity, rate_per_gram) VALUES
(CURDATE(), '24K', 0), (CURDATE(), '22K', 0), (CURDATE(), '20K', 0), (CURDATE(), '18K', 0)
ON DUPLICATE KEY UPDATE rate_per_gram = rate_per_gram;
