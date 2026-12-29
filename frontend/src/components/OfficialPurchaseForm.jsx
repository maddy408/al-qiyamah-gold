import { formatDate, formatINR, formatWeight } from '../utils/format'
import BrandLogo from './BrandLogo'
import BillPhotoImg from './BillPhotoImg'

const TERMS_LIST = [
  '1. நகையை விற்க விரும்புபவர் அவருடைய சொந்த நகைகளை மட்டும் விற்க வேண்டும். விற்க விரும்பும் நகையின் மீது யாராவது சொந்தம் கொண்டாடினாலோ, அதன்உரிமை பற்றி ஏதாவது கேள்வி எழுந்தானோ, அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகை விற்பவர் முழு பொறுப்பு',
  '2. விற்கப்பட்ட நகை திருட்டு நகை அல்லது கையாடல் செய்த நகை என்று தெரியவந்தால், அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகையை விற்பவரை சேரும். நிறுவனத்திற்க்கு அதற்கும் எந்தவித சம்பந்தமும் இல்லை. இதனால் நிறுவனத்திற்கு ஏற்படும் நஷ்டத்தையும், இழப்பீடு தொகையையும் நகை விற்பவர் தான் செலுத்த வேண்டும்.',
  '3. விற்கப்படும் நகையின் தரத்தை சரிபார்க்க முழு உரிமையும் நிறுவனத்திற்கு உண்டு.',
  '4. தனியார் / அரசு வங்கிகளில் உள்ள அடகு நகையை மீட்க பண உதவி நிறுவனத்தால் செய்து தரப்படும். அதற்கான சர்வீஸ் சார்ஜ் நிறுவனத்தின் விதிமுறைக்கு உட்பட்டு வசூல் செய்யப்படும். அதற்கான உரிய நகல்களை நிறுவனத்தில் சமர்பித்து பண உதவியை நிறுவனத்தின் விதிமுறைகளின் கீழ் பெற்றுக் கொள்ளலாம்.',
  '5. பண உதவி பெற்று மறு அடகு வைக்க விரும்புபவர்கள், அதனால் ஏற்படும் அனைத்து நஷ்ட இழப்பீடுகளுக்கும் நகை உரிமையாளரைச் சாரும்.',
  '6. விற்கப்பட்ட பின்பு தங்க ஆபரணத்தில் மீது எந்த உரிமையும், விற்ற நபருக்கு இல்லை என்பதையும் அதற்கு பின் அந்த தங்க நகையின் மீது அனைத்து உரிமையும் நிறுவனத்திற்கு உண்டு என்பதையும் விற்கப்பட்ட நகை திரும்ப கிடைக்காது. என்பதையும் விற்க விரும்பும் நபர் புரிந்து கொள்ள வேண்டும்.',
  '7. அரசு அனுமதி பெற்று CIN எண் மூலம் நிறுவனம் செயல்படுவதால், விற்கப்பட்ட நகைகள் விபரங்களை அதற்கு உண்டான நகல்கள் அனைத்தும் சேகரித்து முறையாக அரசுக்கு அனுப்பி, பாதுகாக்கப்படுவதால் நிறுவனம் கேட்கும் நகல்கள் மற்றும் விவரங்கள் தெளிவாக வழங்கப்பட வேண்டும்.',
  '8. விற்பனை நகை பற்றிய ஒழுங்கு முறை சட்ட திட்டங்களை நிறுவனத்தின் கிளைகளின் அறிவிப்பு பலகையிலும் மற்றும் நிறுவனத்தின் இணையதளத்தின் வாயிலாக அறியலாம்.',
  '9. நகை விற்க விரும்புவர், ஏதேனும் புகார் இருப்பின் நிறுவனத்தின் கிளை மேலாளரை அனுகவும், மண்டல மேலாளரை தீர்க்கப்படாத பட்சத்தில் புகார், மனுவை, அல்கியாமா கோல்டு பிரைவேட் லிமிடெட், 21F/4A புதுமனை வடக்கு தெரு, கடையநல்லூர் - 627751 என்ற முகவரிக்கு அனுப்பவும்.',
  '10. தகவல்களை பயன்படுத்தும் மற்றும் பகிர்வதற்கான ஒப்பந்தம் : நகையை விற்பவரின் நகல் படிவங்களில் அளித்துள்ள தகவல்கள் விளம்பரம், மார்க்கெட்டிங் மற்றும் கிராஸ் சொல்லி நடவடிக்கைகளுக்கு பயன்படுத்தி கொள்ளவும், எனது பதிவு செய்துள்ள மொபைல் எண்ணுக்கும், மின்னஞ்சலுக்கும் அல்லது வசிப்பிட முகவரிக்கும் புதிய திட்டங்கள் மற்றும் சேவைகள் தொடர்பான தகவல்களை பரிமாறிடவும் அல்கியாமா கோல்டு நிறுவனத்திற்கும் மற்றும் அதன் சார்பு நிறுவனத்துக்கும் (அவற்றின் முகவரிகள் பிரதிநிதிகள் உட்பட) அதிகாரம் அளிக்க தேவை.',
]

function FieldRow({ label, value, labelWidth = 'w-[148px]', multiline = false }) {
  return (
    <div className="flex items-start leading-[1.5]">
      <span className={`${labelWidth} shrink-0 whitespace-nowrap`}>{label}</span>
      <span className="w-[16px] shrink-0 text-center">:</span>
      <span className={`flex-1 font-medium text-brand-magenta ${multiline ? 'whitespace-pre-line break-words' : 'break-words'}`}>
        {value || ''}
      </span>
    </div>
  )
}

export default function OfficialPurchaseForm({ bill, settings }) {
  const companyNameTa = settings?.company_name_ta || 'அல்கியாமா கோல்டு பிரைவேட் லிமிடெட்'
  const cinNo = settings?.company_cin || 'U52599TN2022PTC153127'
  const branchDisplay = bill.branch_name_ta || bill.branch_name || ''
  const branchPhone = bill.branch_phone || ''
  const billDateStr = bill.bill_date ? formatDate(bill.bill_date) : ''

  const jewelleryDesc = (bill.items || [])
    .map((it) => `${it.description}${it.purity ? ` (${it.purity})` : ''}`)
    .join(', ')

  const netWeightStr = formatWeight(bill.total_net_weight)
  const grossWeightStr = formatWeight(bill.total_gross_weight)
  const stoneWeightStr = formatWeight(bill.total_stone_weight)
  const marketValueStr = bill.final_amount_formatted || formatINR(bill.final_amount)
  const marketValuePlain = marketValueStr.replace(/^₹\s*/, '')
  const dynamicTerms = settings?.terms_text
    ? settings.terms_text.split(/\r?\n/).map((t) => t.trim()).filter(Boolean)
    : []
  const termsToRender = dynamicTerms.length > 0 ? dynamicTerms : TERMS_LIST

  return (
    <div className="font-tamil-serif text-brand-magenta space-y-6 print:space-y-0">
      {/* ==================== PAGE 1 ==================== */}
      <section className="a4-form-page a4-form-page-break relative mx-auto flex w-[297mm] min-h-[209mm] flex-col justify-between border border-brand-magenta/40 bg-white px-[16mm] py-[11mm] shadow-sm">
        {bill.status === 'cancelled' && (
          <div className="pointer-events-none absolute right-10 top-6 border-2 border-red-600 px-3 py-0.5 text-sm font-bold tracking-wider text-red-600">
            CANCELLED
          </div>
        )}

        <div>
          {/* Company Header */}
          <header className="relative text-center">
            <BrandLogo className="absolute left-0 top-0 w-16" />
            <h1 className="text-[22px] font-bold tracking-wide text-brand-magenta">
              {companyNameTa}
            </h1>
            <div className="mt-0.5 text-[13.5px] font-bold tracking-wider text-brand-magenta">
              CIN NO : {cinNo}
            </div>
            <div className="relative mt-1 flex items-center justify-center text-[11.5px]">
              <div className="flex items-baseline gap-1">
                <span className="inline-block min-w-[34mm] border-b border-dotted border-brand-magenta px-1.5 text-center font-medium">
                  {branchDisplay}
                </span>
                <span>கிளை, தொலைபேசி எண்</span>
                <span className="inline-block min-w-[34mm] border-b border-dotted border-brand-magenta px-1.5 text-center font-medium">
                  {branchPhone}
                </span>
              </div>
              <div className="absolute right-0 top-0 flex items-baseline gap-1 text-[12px]">
                <span>தேதி</span>
                <span className="inline-block min-w-[26mm] border-b border-dotted border-brand-magenta px-1 text-center font-medium">
                  {billDateStr}
                </span>
              </div>
            </div>
          </header>

          {/* Main Body: Left, Middle, and Right Photo Column */}
          <div className="mt-5 grid grid-cols-[1fr_1.05fr_38mm] gap-x-7 px-6 text-[13px]">
            {/* Left Column */}
            <div className="flex flex-col justify-between">
              {/* Group 1: Customer Basic */}
              <div className="space-y-1.5">
                <FieldRow label="பெயர்" value={bill.customer_name} labelWidth="min-w-[155px]" />
                <FieldRow label="தொழில்" value={bill.occupation} labelWidth="min-w-[155px]" />
                <FieldRow label="பிறந்த தேதி" value={bill.dob ? formatDate(bill.dob) : ''} labelWidth="min-w-[155px]" />
                <FieldRow label="முகவரி" value={bill.customer_address} labelWidth="min-w-[155px]" multiline />
              </div>

              {/* Group 2: Contact & Jewellery */}
              <div className="mt-5 space-y-1.5">
                <FieldRow label="அலைபேசி எண்" value={bill.customer_mobile} labelWidth="min-w-[155px]" />
                <FieldRow label="மின்னஞ்சல் முகவரி" value={bill.customer_email} labelWidth="min-w-[155px]" />
                <FieldRow label="நகைகளின் விபரம்" value={jewelleryDesc} labelWidth="min-w-[155px]" multiline />
              </div>

              {/* Group 3: Weights */}
              <div className="mt-6 space-y-1.5">
                <FieldRow label="மொத்த எடை" value={grossWeightStr} labelWidth="min-w-[155px]" />
                <FieldRow label="கற்களின் எடை" value={stoneWeightStr} labelWidth="min-w-[155px]" />
                <FieldRow label="சரியான எடை" value={netWeightStr} labelWidth="min-w-[155px]" />
              </div>
            </div>

            {/* Right Column */}
            <div className="flex flex-col justify-between">
              {/* Group 1: AQG & Proofs */}
              <div className="space-y-1.5">
                <FieldRow label="AQG NO" value={bill.aqg_no} labelWidth="min-w-[225px]" />
                <FieldRow label="அடையாள அத்தாட்சி" value={bill.id_proof_type} labelWidth="min-w-[225px]" />
                <FieldRow label="அடையாள அத்தாட்சி எண்" value={bill.id_proof_number} labelWidth="min-w-[225px]" />
                <FieldRow label="முகவரி அத்தாட்சி" value={bill.address_proof_type} labelWidth="min-w-[225px]" />
                <FieldRow label="முகவரி அத்தாட்சி எண்" value={bill.address_proof_number} labelWidth="min-w-[225px]" />
              </div>

              {/* Group 2: Nominee */}
              <div className="mt-4 space-y-1.5">
                <FieldRow label="நாமினி பெயர்" value={bill.nominee_name} labelWidth="min-w-[225px]" />
                <FieldRow label="உறவு" value={bill.nominee_relation} labelWidth="min-w-[225px]" />
                <FieldRow label="நாமினியின் தொலைபேசி எண்" value={bill.nominee_phone} labelWidth="min-w-[225px]" />
                <FieldRow label="நாமினியின் முகவரி" value={bill.nominee_address} labelWidth="min-w-[225px]" multiline />
              </div>

              {/* Group 3: Market Value */}
              <div className="mt-6 space-y-0.5">
                <div className="leading-[1.45]">நகையின் மொத்த</div>
                <FieldRow label="மார்கெட் மதிப்பு" value={marketValueStr} labelWidth="min-w-[225px]" />
              </div>
            </div>

            {/* Right Column: Customer Photo above Jewellery Photo */}
            <div className="flex flex-col items-center justify-start gap-4 pt-1">
              <div className="w-full" data-testid="print-customer-photo">
                <div className="mb-1 text-center text-[11px] font-bold text-brand-magenta">Customer Photo</div>
                <div className="flex h-[38mm] w-full items-center justify-center overflow-hidden border border-brand-magenta bg-white p-0.5">
                  <BillPhotoImg
                    path={bill.customer_photo_path}
                    dataUrl={bill.customer_photo_data}
                    alt="Customer Photo"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              </div>
              <div className="w-full" data-testid="print-jewellery-photo">
                <div className="mb-1 text-center text-[11px] font-bold text-brand-magenta">Jewellery Photo</div>
                <div className="flex h-[38mm] w-full items-center justify-center overflow-hidden border border-brand-magenta bg-white p-0.5">
                  <BillPhotoImg
                    path={bill.jewellery_photo_path}
                    dataUrl={bill.jewellery_photo_data}
                    alt="Jewellery Photo"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Declaration Box + Revenue Stamp */}
        <div className="mt-4 border border-brand-magenta px-3.5 py-2.5">
          <div className="flex items-stretch gap-4">
            <div className="flex flex-1 flex-col justify-between">
              <div>
                <div className="mb-1.5 text-center text-[12.5px] font-bold italic underline underline-offset-2">
                  உறுதி ஆவணம் :
                </div>
                <p className="text-[12px] leading-[1.65] text-justify">
                  <span className="inline-block min-w-[140px] border-b border-dotted border-brand-magenta px-2 text-center font-semibold">
                    {bill.customer_name || ''}
                  </span>
                  {' '}ஆகிய நான் அல்கியாமா கோல்டு நிறுவனத்தில், எனக்கு சொந்தமான தங்க நகையின் மொத்த எடை{' '}
                  <span className="inline-block min-w-[90px] border-b border-dotted border-brand-magenta px-2 text-center font-semibold">
                    {netWeightStr}
                  </span>
                  , இதை இன்றைய மார்க்கெட் மதிப்பிற்க்கு ரூ.{' '}
                  <span className="inline-block min-w-[95px] border-b border-dotted border-brand-magenta px-2 text-center font-semibold">
                    {marketValuePlain}
                  </span>
                  {' '}என உறுதி அளிக்கிறேன்.
                </p>
              </div>
              <div className="mt-5 text-right text-[12px] font-medium">
                நகை விற்பவரின் பெயரும் கையொப்பமும்
              </div>
            </div>

            <div className="flex w-[25mm] min-h-[26mm] shrink-0 flex-col items-center justify-center border border-brand-magenta text-center text-[11px] font-semibold leading-snug">
              <span>Revenue</span>
              <span>Stamp</span>
              <span>Rs.1/-</span>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== PAGE 2 ==================== */}
      <section className="a4-form-page mx-auto flex w-[297mm] min-h-[209mm] flex-col justify-between border border-brand-magenta/40 bg-white px-[16mm] py-[11mm] shadow-sm">
        <div>
          <h2 className="mb-3.5 text-center text-[15.5px] font-bold underline underline-offset-4">
            நகை விற்க நிபந்தனைகள் :
          </h2>

          <div className="space-y-2 text-[12.3px] leading-[1.52] text-justify">
            {termsToRender.map((term, idx) => (
              <p key={idx}>{term}</p>
            ))}
          </div>
        </div>

        <div className="mt-5 text-right text-[13px] font-medium">
          நகை விற்பவரின் பெயரும் கையொப்பமும்
        </div>
      </section>
    </div>
  )
}
