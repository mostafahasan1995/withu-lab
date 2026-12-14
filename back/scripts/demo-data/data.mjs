// Demo rows for the business dashboard (Arabic, realistic, fictional).
// Phones are in the 05999xxxxx range kept for test accounts; emails use example.com so nothing
// can ever reach a real inbox. Dates are offsets in days from the day of the run.

/** Saudi cities, only added when the server has none (warehouses need a city). */
export const CITIES = [
  {
    name: 'الرياض',
    name_en: 'Riyadh',
    center: [24.7136, 46.6753],
    sw: [24.4, 46.4],
    ne: [25.1, 47.0],
  },
  {
    name: 'جدة',
    name_en: 'Jeddah',
    center: [21.5433, 39.1728],
    sw: [21.25, 39.05],
    ne: [21.95, 39.35],
  },
  {
    name: 'الدمام',
    name_en: 'Dammam',
    center: [26.4207, 50.0888],
    sw: [26.3, 49.9],
    ne: [26.55, 50.2],
  },
  {
    name: 'أبها',
    name_en: 'Abha',
    center: [18.2164, 42.5053],
    sw: [18.15, 42.45],
    ne: [18.3, 42.6],
  },
];

/** Employee types: each one is added when the server does not have it yet (an employee needs a type). */
export const EMPLOYEE_TYPES = [
  'دوام كامل',
  'دوام جزئي',
  'عقد مؤقت',
  'عمل موسمي',
  'متدرب',
  'عمل عن بعد',
  'عمل بالساعة',
  'عمل حر',
];

export const TERMS = {
  insurance: true,
  insurance_value: 500,
  number_cancellation_days: true,
  number_cancellation_days_value: 3,
  conditions:
    '<p><strong>شروط الإقامة</strong></p><ul><li>تسجيل الدخول من الساعة 4 عصرًا والخروج حتى 12 ظهرًا.</li><li>يُمنع التدخين داخل الوحدات المغلقة.</li><li>يلتزم الضيف بعدد الأشخاص المحدد في الحجز.</li><li>يُسترد مبلغ التأمين خلال 3 أيام عمل بعد التأكد من سلامة الوحدة.</li></ul>',
  cancellation_policy:
    '<p>الإلغاء مجاني قبل 3 أيام من موعد الوصول. عند الإلغاء خلال أقل من 3 أيام يُخصم 50% من قيمة الليلة الأولى، ولا يُسترد المبلغ عند عدم الحضور.</p>',
};

export const CONTRACTS = [
  {
    name: 'عقد إيجار يومي للشاليهات',
    description: 'عقد الإقامة القصيرة في الشاليهات والاستراحات',
    active: true,
    content:
      '<p>تم الاتفاق بين المؤجر والمستأجر على استئجار الوحدة المذكورة في الحجز للمدة المحددة فيه.</p><ol><li>يلتزم المستأجر بالمحافظة على محتويات الوحدة وإعادتها بحالتها.</li><li>يُدفع مبلغ تأمين يُسترد بعد المعاينة.</li><li>يُمنع إقامة المناسبات دون موافقة مسبقة من المؤجر.</li></ol>',
  },
  {
    name: 'عقد إيجار شهري للشقق المفروشة',
    description: 'عقد للإقامة الشهرية في الشقق المفروشة',
    active: true,
    content:
      '<p>يقر المستأجر باستلام الشقة مفروشة وبحالة جيدة، ويلتزم بسداد الإيجار الشهري في موعده.</p><ol><li>مدة العقد شهر قابل للتجديد.</li><li>فواتير الكهرباء والمياه على المؤجر ما لم يُتفق على غير ذلك.</li><li>الإشعار بالإخلاء قبل 7 أيام على الأقل.</li></ol>',
  },
  {
    name: 'عقد حجز المناسبات العائلية',
    description: 'حجز الاستراحة للمناسبات والحفلات العائلية',
    active: true,
    content:
      '<p>يتم حجز الاستراحة للمناسبة العائلية المحددة في الحجز، مع الالتزام بالأنظمة والهدوء بعد الساعة 12 ليلًا.</p><ul><li>الحد الأقصى للحضور حسب سعة الوحدة.</li><li>التنظيف بعد المناسبة على المؤجر.</li></ul>',
  },
  {
    name: 'عقد إيجار الشركات',
    description: 'عقد إقامة موظفي الشركات والجهات',
    active: true,
    content:
      '<p>عقد بين المؤجر والشركة المستأجرة لإقامة موظفيها، وتصدر فاتورة ضريبية باسم الشركة.</p><ol><li>السداد خلال 30 يومًا من تاريخ الفاتورة.</li><li>تتحمل الشركة أي تلفيات يتسبب بها موظفوها.</li></ol>',
  },
  {
    name: 'عقد موسم الصيف (موقوف)',
    description: 'عقد الموسم الصيفي السابق',
    active: false,
    content:
      '<p>عقد خاص بموسم الصيف بأسعار موسمية، تم إيقافه بنهاية الموسم.</p>',
  },
];

/**
 * Properties and their units (wizard). `category`, `hosting`, `entry` are lookup names of the
 * server (matched case-insensitively, the first one is used when a name is missing).
 */
export const PROPERTIES = [
  {
    name: 'منتجع شاطئ اللؤلؤ',
    description:
      'منتجع شاليهات على شاطئ أبحر الشمالية بإطلالة مباشرة على البحر الأحمر.',
    location: {
      city: 'جدة',
      neighborhood: 'أبحر الشمالية',
      street: 'طريق الكورنيش الشمالي',
      building: '21',
      zip_code: '23816',
      lat: '21.7495',
      lng: '39.1258',
    },
    units: [
      {
        key: 'U1',
        title: 'شاليه اللؤلؤة الزرقاء',
        description:
          'شاليه بمسبح خاص وجلسة خارجية على البحر، مناسب للعائلات الكبيرة.',
        category: 'chalet',
        reservation_type: 'request',
        price: 1200,
        weekend: 1500,
        guests: 12,
        num_unit: 'A-1',
        features: ['wi-fi', 'swimming pool', 'parking'],
      },
      {
        key: 'U2',
        title: 'شاليه المرجان',
        description: 'شاليه هادئ بغرفتي نوم ومسبح مدفأ وألعاب أطفال.',
        category: 'chalet',
        reservation_type: 'request',
        price: 950,
        weekend: 1200,
        guests: 8,
        num_unit: 'A-2',
        features: ['wi-fi', 'swimming pool'],
      },
    ],
  },
  {
    name: 'فلل النخيل الريفية',
    description:
      'فلل واستراحات وسط مزارع النخيل في العمارية، مثالية للمناسبات ونهايات الأسبوع.',
    location: {
      city: 'الرياض',
      neighborhood: 'العمارية',
      street: 'طريق العمارية',
      building: '7',
      zip_code: '13981',
      lat: '24.8231',
      lng: '46.4189',
    },
    units: [
      {
        key: 'U3',
        title: 'فيلا النخيل الكبرى',
        description: 'فيلا بخمس غرف ومجلس رجال ونساء ومسبح كبير وملعب.',
        category: 'villa',
        reservation_type: 'request',
        price: 1800,
        weekend: 2200,
        guests: 20,
        num_unit: 'V-1',
        features: ['wi-fi', 'swimming pool', 'parking'],
      },
      {
        key: 'U4',
        title: 'استراحة السدرة',
        description:
          'استراحة للمناسبات بجلسات خارجية ومطبخ مجهز، تؤجر باليوم أو بالساعة.',
        category: 'resort',
        reservation_type: 'auto',
        price: 1400,
        hour_price: 250,
        weekend: 1700,
        guests: 30,
        num_unit: 'R-1',
        features: ['parking', 'wi-fi'],
      },
    ],
  },
  {
    name: 'شقق الروضة المفروشة',
    description:
      'شقق فندقية مفروشة في حي الروضة قريبة من الخدمات ومحطات المترو.',
    location: {
      city: 'الرياض',
      neighborhood: 'الروضة',
      street: 'شارع خالد بن الوليد',
      building: '4410',
      zip_code: '13212',
      lat: '24.7322',
      lng: '46.7765',
    },
    units: [
      {
        key: 'U5',
        title: 'شقة الروضة 101 - غرفتين',
        description:
          'شقة بغرفتي نوم وصالة ومطبخ، مناسبة للعائلات الصغيرة ورجال الأعمال.',
        category: 'apartment',
        reservation_type: 'auto',
        price: 450,
        weekend: 550,
        guests: 4,
        num_unit: '101',
        features: ['wi-fi', 'parking'],
      },
      {
        key: 'U6',
        title: 'شقة الروضة 204 - ثلاث غرف',
        description:
          'شقة واسعة بثلاث غرف نوم وصالتين وغسالة، دخول ذاتي بقفل ذكي.',
        category: 'apartment',
        reservation_type: 'request',
        price: 600,
        weekend: 700,
        guests: 6,
        num_unit: '204',
        features: ['wi-fi'],
      },
    ],
  },
];

export const CUSTOMERS = [
  {
    key: 'C1',
    username: 'عبدالله بن سعد القحطاني',
    phone: '966599990101',
    identity: '1087654321',
    identity_type: 'identity',
    nationality: 'سعودي',
    country: 'السعودية',
    city: 'الرياض',
    neighborhood: 'الملقا',
    street: 'طريق أنس بن مالك',
    building: '8123',
    postal: '13521',
    birth: '1988-04-12',
  },
  {
    key: 'C2',
    username: 'شركة الأفق للتجارة',
    company: 'شركة الأفق للتجارة المحدودة',
    phone: '966599990102',
    identity: '1045678912',
    identity_type: 'identity',
    nationality: 'سعودي',
    country: 'السعودية',
    city: 'جدة',
    neighborhood: 'الروضة',
    street: 'شارع صاري',
    building: '2231',
    postal: '23435',
    tax: '310245678900003',
  },
  {
    key: 'C3',
    username: 'نورة بنت فهد العتيبي',
    phone: '966599990103',
    identity: '1123456780',
    identity_type: 'identity',
    nationality: 'سعودية',
    country: 'السعودية',
    city: 'الرياض',
    neighborhood: 'النرجس',
    street: 'شارع الثمامة',
    building: '6650',
    postal: '13327',
    birth: '1992-09-03',
  },
  {
    key: 'C4',
    username: 'محمد أحمد الزهراني',
    phone: '966599990104',
    identity: '1098765432',
    identity_type: 'identity',
    nationality: 'سعودي',
    country: 'السعودية',
    city: 'الدمام',
    neighborhood: 'الشاطئ',
    street: 'طريق الخليج',
    building: '3310',
    postal: '32413',
    birth: '1985-01-27',
  },
  {
    key: 'C5',
    username: 'أحمد محمود عبدالرحمن',
    phone: '966599990105',
    identity: '2456789013',
    identity_type: 'residence',
    nationality: 'مصري',
    country: 'السعودية',
    city: 'الرياض',
    neighborhood: 'العليا',
    street: 'شارع التحلية',
    building: '7020',
    postal: '12241',
    birth: '1990-06-18',
  },
  {
    key: 'C6',
    username: 'مؤسسة رواد الضيافة',
    company: 'مؤسسة رواد الضيافة للخدمات',
    phone: '966599990106',
    identity: '1067894523',
    identity_type: 'identity',
    nationality: 'سعودي',
    country: 'السعودية',
    city: 'أبها',
    neighborhood: 'المنسك',
    street: 'طريق الملك فهد',
    building: '1190',
    postal: '62521',
    tax: '300987654300003',
  },
  {
    key: 'C7',
    username: 'ريم سالم الشهري',
    phone: '966599990107',
    identity: '1134567892',
    identity_type: 'identity',
    nationality: 'سعودية',
    country: 'السعودية',
    city: 'جدة',
    neighborhood: 'الشاطئ',
    street: 'شارع الأمير فيصل بن فهد',
    building: '4502',
    postal: '23514',
    birth: '1995-11-30',
  },
  {
    key: 'C8',
    username: 'خالد إبراهيم الدوسري',
    phone: '966599990108',
    identity: '1076543219',
    identity_type: 'identity',
    nationality: 'سعودي',
    country: 'السعودية',
    city: 'الخبر',
    neighborhood: 'العقربية',
    street: 'شارع الملك خالد',
    building: '2875',
    postal: '34445',
    birth: '1983-03-09',
  },
];

/** The tenant who sends the booking requests; the first free phone of this list is used. */
export const TEST_USER = {
  phones: [
    '966599990050',
    '966599990051',
    '966599990052',
    '966599990053',
    '966599990054',
  ],
  profile: {
    username: 'فيصل عبدالعزيز المطيري',
    city: 'الرياض',
    country: 'السعودية',
    nationality: 'سعودي',
  },
};

export const COUPONS = [
  {
    name: 'خصم الافتتاح',
    code: 'WELCOME15',
    type_coupon: 'percent',
    value_coupon: 15,
    num_usage: 100,
    from: -10,
    to: 50,
    status: 'active',
  },
  {
    name: 'عرض اليوم الوطني',
    code: 'NATIONAL94',
    type_coupon: 'percent',
    value_coupon: 20,
    num_usage: 50,
    from: -80,
    to: -70,
    status: 'inactive',
  },
  {
    name: 'خصم العائلات',
    code: 'FAMILY200',
    type_coupon: 'fixed',
    value_coupon: 200,
    num_usage: 30,
    from: -5,
    to: 60,
    status: 'active',
  },
  {
    name: 'شتاء جدة',
    code: 'WINTER10',
    type_coupon: 'percent',
    value_coupon: 10,
    num_usage: 80,
    from: 0,
    to: 90,
    status: 'active',
  },
  {
    name: 'عملاء الشركات',
    code: 'CORP300',
    type_coupon: 'fixed',
    value_coupon: 300,
    num_usage: 20,
    from: -15,
    to: 120,
    status: 'active',
  },
  {
    name: 'نهاية الأسبوع',
    code: 'WEEKEND50',
    type_coupon: 'fixed',
    value_coupon: 50,
    num_usage: 200,
    from: 5,
    to: 35,
    status: 'inactive',
  },
];

/** Offers per unit; periods of one unit never overlap. */
export const OFFERS = [
  {
    name: 'عرض إجازة منتصف العام',
    unit: 'U1',
    type_offer: 'percent',
    value_offer: 10,
    num_usage: 20,
    from: 25,
    to: 40,
    status: 'active',
  },
  {
    name: 'عرض الشتاء على المرجان',
    unit: 'U2',
    type_offer: 'fixed',
    value_offer: 150,
    num_usage: 15,
    from: -3,
    to: 20,
    status: 'active',
  },
  {
    name: 'خصم الحجز المبكر للفيلا',
    unit: 'U3',
    type_offer: 'percent',
    value_offer: 12,
    num_usage: 10,
    from: 60,
    to: 90,
    status: 'active',
  },
  {
    name: 'عرض المناسبات',
    unit: 'U4',
    type_offer: 'fixed',
    value_offer: 200,
    num_usage: 25,
    from: 35,
    to: 65,
    status: 'inactive',
  },
  {
    name: 'إقامة أسبوعية بسعر مخفض',
    unit: 'U5',
    type_offer: 'percent',
    value_offer: 8,
    num_usage: 40,
    from: -2,
    to: 45,
    status: 'active',
  },
  {
    name: 'عرض رمضان',
    unit: 'U6',
    type_offer: 'percent',
    value_offer: 15,
    num_usage: 30,
    from: 70,
    to: 100,
    status: 'active',
  },
];

/** Last-minute deals (they expire at noon of the next day). */
export const DEALS = [
  { unit: 'U3', price: 1500 },
  { unit: 'U4', price: 1150 },
  { unit: 'U6', price: 520 },
];

export const BANK_ACCOUNTS = [
  {
    bank_name: 'مصرف الراجحي',
    account_name: 'حساب التحصيل الرئيسي',
    account_number: '608010167519',
    iban_number: 'SA0380000000608010167519',
    link: true,
  },
  {
    bank_name: 'البنك الأهلي السعودي',
    account_name: 'حساب المصروفات التشغيلية',
    account_number: '10023456780012',
    iban_number: 'SA4410000010023456780012',
    link: true,
  },
  {
    bank_name: 'مصرف الإنماء',
    account_name: 'حساب التأمينات المستردة',
    account_number: '68201234567000',
    iban_number: 'SA7105000068201234567000',
    link: false,
  },
];

/**
 * Reception bookings made by the business. `days`: [from, to] offsets; hourly ones give the day
 * offset and the hours. `pay`: payment lines (cash, or transfer into the first bank).
 */
export const BOOKINGS = [
  {
    key: 'B1',
    customer: 'C1',
    unit: 'U5',
    days: [-26, -23],
    escorts: 2,
    pay: [{ method: 'cash', amount: 'full' }],
    note: 'وصول متأخر بعد العشاء',
  },
  {
    key: 'B2',
    customer: 'C2',
    unit: 'U3',
    days: [-20, -18],
    escorts: 14,
    pay: [{ method: 'transfer', amount: 'full' }],
    note: 'حجز لموظفي الشركة - فاتورة باسم الشركة',
  },
  {
    key: 'B3',
    customer: 'C3',
    unit: 'U4',
    days: [-1, 2],
    escorts: 9,
    children: 4,
    pay: [{ method: 'cash', amount: 1000 }],
    note: 'مناسبة عائلية - تجهيز الجلسة الخارجية',
  },
  {
    key: 'B4',
    customer: 'C4',
    unit: 'U1',
    days: [14, 17],
    escorts: 6,
    children: 3,
    pay: [{ method: 'transfer', amount: 1500 }],
    note: 'طلب تجهيز المسبح المدفأ',
  },
  {
    key: 'B5',
    customer: 'C5',
    unit: 'U5',
    days: [20, 23],
    escorts: 1,
    pay: [],
    note: 'الدفع عند الوصول',
  },
  {
    key: 'B6',
    customer: 'C6',
    unit: 'U2',
    days: [36, 38],
    escorts: 5,
    pay: [{ method: 'cash', amount: 'full' }],
    note: 'رحلة موظفي المؤسسة',
  },
  {
    key: 'B7',
    customer: 'C1',
    unit: 'U4',
    hourly: { day: 10, from: '16:00', to: '22:00' },
    escorts: 15,
    pay: [{ method: 'cash', amount: 500 }],
    note: 'حفل تخرج - حجز بالساعة',
  },
  {
    key: 'B8',
    customer: 'C7',
    unit: 'U6',
    days: [8, 10],
    escorts: 3,
    pay: [],
    note: 'تم الإلغاء بطلب العميل',
    cancel: 'اعتذر العميل لظرف طارئ',
  },
  {
    key: 'B9',
    customer: 'C8',
    unit: 'U3',
    days: [28, 30],
    escorts: 12,
    pay: [],
    note: 'ألغي لتعارض مع صيانة المسبح',
    cancel: 'صيانة المسبح في نفس الفترة',
  },
];

/** Booking requests of the test user, left waiting for the business. */
export const REQUESTS = [
  { key: 'R1', unit: 'U1', days: [27, 29], escorts: 4, children: 2 },
  { key: 'R2', unit: 'U2', days: [42, 44], escorts: 3 },
  { key: 'R3', unit: 'U3', days: [48, 50], escorts: 10, children: 5 },
  { key: 'R4', unit: 'U6', days: [31, 35], escorts: 2 },
  { key: 'R5', unit: 'U1', days: [56, 58], escorts: 6 },
  { key: 'R6', unit: 'U3', days: [63, 65], escorts: 8, children: 2 },
];

/** Unit reviews: by the test user and by three of the customers (their own seeded accounts). */
export const REVIEWS = [
  {
    by: 'TEST',
    unit: 'U1',
    scores: [5, 5, 4, 5, 4],
    reason: 'شاليه نظيف جدًا والمسبح ممتاز، والاستقبال كان سريعًا.',
  },
  {
    by: 'TEST',
    unit: 'U5',
    scores: [4, 4, 5, 4, 5],
    reason: 'موقع الشقة ممتاز وقريبة من كل الخدمات، السعر مناسب.',
  },
  {
    by: 'TEST',
    unit: 'U3',
    scores: [5, 4, 4, 5, 3],
    reason: 'الفيلا واسعة ومناسبة للعائلة، نتمنى تحسين الإضاءة الخارجية.',
  },
  {
    by: 'C1',
    unit: 'U5',
    scores: [4, 5, 5, 5, 4],
    reason: 'إقامة مريحة وتعامل راقٍ من المضيف.',
  },
  {
    by: 'C1',
    unit: 'U4',
    scores: [5, 5, 5, 4, 5],
    reason: 'الاستراحة مجهزة بالكامل لحفلات التخرج.',
  },
  {
    by: 'C3',
    unit: 'U4',
    scores: [3, 4, 3, 4, 3],
    reason: 'المكان جميل لكن التكييف في المجلس يحتاج صيانة.',
  },
  {
    by: 'C4',
    unit: 'U1',
    scores: [5, 5, 5, 5, 5],
    reason: 'تجربة رائعة، أنصح به بشدة.',
  },
  {
    by: 'C4',
    unit: 'U2',
    scores: [4, 3, 4, 4, 4],
    reason: 'شاليه جيد، يحتاج تحديث بعض الأثاث.',
  },
];

export const PRODUCT_UNITS = [
  { name: 'حبة', symbol: 'حبة' },
  { name: 'كرتون', symbol: 'كرتون' },
  { name: 'لتر', symbol: 'لتر' },
  { name: 'كيلوجرام', symbol: 'كجم' },
  { name: 'طقم', symbol: 'طقم' },
];

export const PRODUCT_CATEGORIES = [
  'مستلزمات الضيافة',
  'منظفات ومعقمات',
  'مفروشات وبياضات',
  'مستلزمات المسابح',
  'أدوات صيانة',
];

export const PRODUCT_BRANDS = [
  { name: 'نوفا', description: 'مياه شرب معبأة' },
  { name: 'فاين', description: 'مناديل ومنتجات ورقية' },
  { name: 'كلوركس', description: 'منظفات ومعقمات منزلية' },
  { name: 'العربية للمفروشات', description: 'مفروشات فندقية وبياضات' },
  { name: 'بول كير', description: 'كيماويات ومستلزمات المسابح' },
];

export const WAREHOUSES = [
  {
    key: 'W1',
    name: 'مستودع أبحر الرئيسي',
    phone: '966599990201',
    city: 'جدة',
    street: 'شارع الأمير عبدالمجيد، أبحر الشمالية',
    email: 'obhur.store@example.com',
  },
  {
    key: 'W2',
    name: 'مستودع العمارية',
    phone: '966599990202',
    city: 'الرياض',
    street: 'طريق العمارية، مزرعة النخيل',
    email: 'ammariyah.store@example.com',
  },
  {
    key: 'W3',
    name: 'مخزن شقق الروضة',
    phone: '966599990203',
    city: 'الرياض',
    street: 'شارع خالد بن الوليد، الروضة',
    email: 'rawdah.store@example.com',
  },
];

/** Products: `unit`, `category`, `brand` are names from the lists above; `wh` a warehouse key. */
export const PRODUCTS = [
  {
    code: 'HSP-001',
    name: 'مياه معدنية 330 مل',
    details: 'كرتون 40 عبوة لغرف الضيوف',
    unit: 'كرتون',
    category: 'مستلزمات الضيافة',
    brand: 'نوفا',
    wh: 'W1',
    purchase: 18,
    sale: 25,
    alert: 10,
  },
  {
    code: 'HSP-002',
    name: 'مناديل وجه 200 منديل',
    details: 'علبة مناديل لكل وحدة',
    unit: 'حبة',
    category: 'مستلزمات الضيافة',
    brand: 'فاين',
    wh: 'W1',
    purchase: 4.5,
    sale: 7,
    alert: 30,
  },
  {
    code: 'HSP-003',
    name: 'قهوة عربية محمصة',
    details: 'كيس قهوة عربية بالهيل للضيافة',
    unit: 'كيلوجرام',
    category: 'مستلزمات الضيافة',
    brand: 'نوفا',
    wh: 'W2',
    purchase: 65,
    sale: 90,
    alert: 5,
  },
  {
    code: 'CLN-001',
    name: 'معقم أسطح 4 لتر',
    details: 'معقم متعدد الاستخدام للمطابخ ودورات المياه',
    unit: 'لتر',
    category: 'منظفات ومعقمات',
    brand: 'كلوركس',
    wh: 'W1',
    purchase: 22,
    sale: null,
    alert: 8,
  },
  {
    code: 'CLN-002',
    name: 'منظف أرضيات بالصنوبر',
    details: 'عبوة 3 لتر',
    unit: 'لتر',
    category: 'منظفات ومعقمات',
    brand: 'كلوركس',
    wh: 'W3',
    purchase: 15,
    sale: null,
    alert: 10,
  },
  {
    code: 'LIN-001',
    name: 'طقم مفارش سرير مزدوج',
    details: 'قطن مصري أبيض، ملاءة وغطاء لحاف وأربع أكياس مخدات',
    unit: 'طقم',
    category: 'مفروشات وبياضات',
    brand: 'العربية للمفروشات',
    wh: 'W2',
    purchase: 180,
    sale: null,
    alert: 6,
  },
  {
    code: 'LIN-002',
    name: 'منشفة استحمام كبيرة',
    details: 'منشفة قطنية 70×140 سم',
    unit: 'حبة',
    category: 'مفروشات وبياضات',
    brand: 'العربية للمفروشات',
    wh: 'W3',
    purchase: 28,
    sale: 45,
    alert: 20,
  },
  {
    code: 'POL-001',
    name: 'كلور مسابح حبيبات',
    details: 'دلو 10 كجم لتعقيم مياه المسابح',
    unit: 'كيلوجرام',
    category: 'مستلزمات المسابح',
    brand: 'بول كير',
    wh: 'W1',
    purchase: 14,
    sale: null,
    alert: 15,
  },
  {
    code: 'POL-002',
    name: 'شرائح فحص مياه المسبح',
    details: 'علبة 50 شريحة لقياس الكلور والحموضة',
    unit: 'حبة',
    category: 'مستلزمات المسابح',
    brand: 'بول كير',
    wh: 'W2',
    purchase: 35,
    sale: null,
    alert: 4,
  },
  {
    code: 'MNT-001',
    name: 'لمبة ليد 12 واط',
    details: 'إضاءة بيضاء موفرة للطاقة',
    unit: 'حبة',
    category: 'أدوات صيانة',
    brand: 'فاين',
    wh: 'W3',
    purchase: 9,
    sale: null,
    alert: 25,
  },
];

export const SUPPLIERS = [
  {
    key: 'S1',
    name: 'سعيد الغامدي',
    company_name: 'مؤسسة الواحة للمواد الاستهلاكية',
    phone: '966599990301',
    email: 'alwaha.supplies@example.com',
    address: 'جدة - حي الصفا - شارع الأمير متعب',
    payment_method: 'cache',
  },
  {
    key: 'S2',
    name: 'ماجد الحربي',
    company_name: 'شركة النقاء للمنظفات',
    phone: '966599990302',
    email: 'alnaqaa.clean@example.com',
    address: 'الرياض - المنطقة الصناعية الثانية',
    payment_method: 'delivery',
  },
  {
    key: 'S3',
    name: 'فهد السبيعي',
    company_name: 'مصنع الريف للمفروشات الفندقية',
    phone: '966599990303',
    email: 'alreef.linen@example.com',
    address: 'الرياض - حي السلي - طريق الخرج',
    payment_method: 'delivery',
  },
  {
    key: 'S4',
    name: 'عمر باشا',
    company_name: 'شركة أزرق لمستلزمات المسابح',
    phone: '966599990304',
    email: 'azraq.pools@example.com',
    address: 'جدة - حي الحمراء - شارع فلسطين',
    payment_method: 'cache',
  },
  {
    key: 'S5',
    name: 'ياسر القرني',
    company_name: 'مؤسسة البناء الحديث للصيانة',
    phone: '966599990305',
    email: 'modern.maint@example.com',
    address: 'أبها - حي الموظفين',
    payment_method: 'cache',
  },
  {
    key: 'S6',
    name: 'تركي العنزي',
    company_name: 'محمصة البن الذهبي',
    phone: '966599990306',
    email: 'golden.coffee@example.com',
    address: 'الدمام - حي الفيصلية',
    payment_method: 'delivery',
  },
];

/** Purchase invoices: `lines` = [product code, count, unit price]; `pay`: paid amount (or 'full'). */
export const PURCHASES = [
  {
    number: 'PO-2026-1101',
    supplier: 'S1',
    term: 'cash',
    release: -40,
    supply: -39,
    lines: [
      ['HSP-001', 30, 18],
      ['HSP-002', 120, 4.5],
    ],
    pay: 'full',
  },
  {
    number: 'PO-2026-1108',
    supplier: 'S2',
    term: 'net30',
    release: -33,
    supply: -32,
    lines: [
      ['CLN-001', 40, 22],
      ['CLN-002', 36, 15],
    ],
    pay: 1000,
  },
  {
    number: 'PO-2026-1115',
    supplier: 'S3',
    term: 'net30',
    release: -26,
    supply: -24,
    lines: [
      ['LIN-001', 20, 180],
      ['LIN-002', 60, 28],
    ],
    pay: 0,
  },
  {
    number: 'PO-2026-1122',
    supplier: 'S4',
    term: 'cash',
    release: -19,
    supply: -19,
    lines: [
      ['POL-001', 50, 14],
      ['POL-002', 10, 35],
    ],
    pay: 'full',
  },
  {
    number: 'PO-2026-1201',
    supplier: 'S6',
    term: 'net30',
    release: -9,
    supply: -8,
    lines: [['HSP-003', 25, 65]],
    pay: 0,
  },
  {
    number: 'PO-2026-1205',
    supplier: 'S5',
    term: 'cash',
    release: -5,
    supply: -5,
    lines: [['MNT-001', 80, 9]],
    pay: 'full',
  },
];

/** Returned purchase invoices: part of a purchase sent back. */
export const RETURNS = [
  {
    number: 'RT-2026-0012',
    parent: 'PO-2026-1115',
    supplier: 'S3',
    release: -20,
    lines: [['LIN-002', 6, 28]],
  },
  {
    number: 'RT-2026-0015',
    parent: 'PO-2026-1108',
    supplier: 'S2',
    release: -25,
    lines: [['CLN-002', 4, 15]],
  },
];

/** Manual journal entries: `lines` = [account code, debit, credit, comment]. */
export const JOURNALS = [
  {
    description: 'إيداع رأس المال في حساب البنك الجاري',
    date: -60,
    lines: [
      ['01.02.02.01', 150000, 0, 'إيداع الشركاء'],
      ['03.01.01', 0, 150000, 'رأس المال المسجل'],
    ],
  },
  {
    description: 'سداد إيجار مستودع العمارية لشهر نوفمبر',
    date: -38,
    lines: [
      ['05.02.04', 6500, 0, 'إيجار شهر نوفمبر'],
      ['01.02.02.01', 0, 6500, 'تحويل بنكي'],
    ],
  },
  {
    description: 'فاتورة كهرباء شاليهات أبحر',
    date: -30,
    lines: [
      ['05.02.10', 2840.5, 0, 'الشركة السعودية للكهرباء'],
      ['01.02.01.01', 0, 2840.5, 'سداد نقدي'],
    ],
  },
  {
    description: 'حملة إعلانية على منصات التواصل',
    date: -21,
    lines: [
      ['05.02.03', 4200, 0, 'إعلانات موسم الشتاء'],
      ['01.02.02.01', 0, 4200, 'بطاقة الشركة'],
    ],
  },
  {
    description: 'رسوم تجديد السجل التجاري ورخصة البلدية',
    date: -14,
    lines: [
      ['05.02.08', 1600, 0, 'رسوم حكومية'],
      ['01.02.01.01', 0, 1600, ''],
    ],
  },
  {
    description: 'ضيافة وفود الشركات في فيلا النخيل',
    date: -6,
    lines: [
      ['05.02.12', 950, 0, 'قهوة وتمور وحلويات'],
      ['01.02.01.01', 0, 950, 'من الصندوق'],
    ],
  },
];

/** HR pay rules ("ساعات الإضافة" / "ساعات التأخير"). */
export const HR_RULES = [
  { type: 'delay', from_minute: 15, to_minute: 30, salary_percentage: 1 },
  { type: 'delay', from_minute: 31, to_minute: 60, salary_percentage: 2 },
  { type: 'delay', from_minute: 61, to_minute: 120, salary_percentage: 4 },
  { type: 'extra', from_minute: 60, to_minute: 120, salary_percentage: 1.5 },
  { type: 'extra', from_minute: 121, to_minute: 240, salary_percentage: 3 },
];

export const EMPLOYEES = [
  {
    ide: 'EMP-1001',
    first_name: 'سلطان',
    last_name: 'العمري',
    gender: 'male',
    birth_date: '1987-05-14',
    nationality: 'سعودي',
    job_title: 'مدير التشغيل',
    mobile: '966599990401',
    bank: 'مصرف الراجحي',
    account: 'SA4480000123456789012345',
    salary: 12000,
    housing: 3000,
    transport: 800,
    type: 0,
  },
  {
    ide: 'EMP-1002',
    first_name: 'هند',
    last_name: 'المالكي',
    gender: 'female',
    birth_date: '1993-08-22',
    nationality: 'سعودية',
    job_title: 'محاسبة',
    mobile: '966599990402',
    bank: 'البنك الأهلي السعودي',
    account: 'SA1210000098765432101234',
    salary: 8500,
    housing: 2000,
    transport: 500,
    type: 0,
  },
  {
    ide: 'EMP-1003',
    first_name: 'عبدالرحمن',
    last_name: 'الشمري',
    gender: 'male',
    birth_date: '1995-02-10',
    nationality: 'سعودي',
    job_title: 'موظف استقبال',
    mobile: '966599990403',
    bank: 'مصرف الإنماء',
    account: 'SA6705000012345678901234',
    salary: 6000,
    housing: 1500,
    transport: 400,
    type: 0,
  },
  {
    ide: 'EMP-1004',
    first_name: 'جوزيف',
    last_name: 'فرنانديز',
    gender: 'male',
    birth_date: '1989-12-01',
    nationality: 'فلبيني',
    job_title: 'فني صيانة',
    mobile: '966599990404',
    bank: 'مصرف الراجحي',
    account: 'SA0980000555566667777888',
    salary: 3500,
    housing: 800,
    transport: 300,
    type: 0,
  },
  {
    ide: 'EMP-1005',
    first_name: 'محمد',
    last_name: 'رحمن',
    gender: 'male',
    birth_date: '1991-07-19',
    nationality: 'بنغلاديشي',
    job_title: 'عامل نظافة',
    mobile: '966599990405',
    bank: 'مصرف الراجحي',
    account: 'SA3380000111122223333444',
    salary: 2200,
    housing: 500,
    transport: 200,
    type: 0,
  },
  {
    ide: 'EMP-1006',
    first_name: 'لمى',
    last_name: 'القحطاني',
    gender: 'female',
    birth_date: '1998-04-05',
    nationality: 'سعودية',
    job_title: 'منسقة حجوزات',
    mobile: '966599990406',
    bank: 'البنك الأهلي السعودي',
    account: 'SA5610000077788899900011',
    salary: 5500,
    housing: 0,
    transport: 400,
    type: 1,
  },
  {
    ide: 'EMP-1007',
    first_name: 'ناصر',
    last_name: 'الحارثي',
    gender: 'male',
    birth_date: '1984-10-28',
    nationality: 'سعودي',
    job_title: 'حارس أمن',
    mobile: '966599990407',
    bank: 'مصرف الإنماء',
    account: 'SA2205000099988877766655',
    salary: 4000,
    housing: 1000,
    transport: 300,
    type: 2,
  },
];

/** Attendance: [employee ide, day offset, entry, exit]. */
export const ATTENDANCE = [
  ['EMP-1001', -3, '08:02', '17:05'],
  ['EMP-1002', -3, '08:15', '16:30'],
  ['EMP-1003', -3, '07:58', '16:00'],
  ['EMP-1004', -3, '09:40', '18:10'],
  ['EMP-1005', -3, '06:55', '15:05'],
  ['EMP-1001', -2, '07:55', '18:20'],
  ['EMP-1002', -2, '08:00', '16:05'],
  ['EMP-1003', -2, '08:35', '16:10'],
  ['EMP-1006', -2, '12:00', '18:00'],
  ['EMP-1007', -2, '20:00', '23:55'],
  ['EMP-1004', -1, '08:05', '17:00'],
  ['EMP-1005', -1, '07:00', '15:30'],
];

/** Bonuses: [employee ide, day offset, type, value, description]. */
export const REWARDS = [
  ['EMP-1001', -12, 'awarding', 1500, 'مكافأة تحقيق نسبة إشغال 90% في نوفمبر'],
  ['EMP-1003', -10, 'commission', 450, 'عمولة حجوزات الاستقبال المباشرة'],
  ['EMP-1006', -8, 'commission', 380, 'عمولة حجوزات الشركات'],
  ['EMP-1004', -7, 'awarding', 300, 'إنجاز صيانة المسابح قبل الموعد'],
  ['EMP-1005', -4, 'others', 200, 'بدل عمل إضافي في عطلة نهاية الأسبوع'],
  ['EMP-1002', -2, 'awarding', 700, 'إقفال الحسابات الشهرية دون ملاحظات'],
];

/** Deductions: [employee ide, day offset, type, value, description]. */
export const DISCOUNTS = [
  ['EMP-1004', -15, 'violation_system', 150, 'تأخر متكرر عن بداية الدوام'],
  ['EMP-1007', -11, 'violation_system', 100, 'غياب عن نوبة ليلية دون إشعار'],
  ['EMP-1003', -9, 'advance_payment', 500, 'قسط السلفة لشهر ديسمبر'],
  ['EMP-1005', -6, 'other_payments', 120, 'تلف أداة تنظيف'],
  ['EMP-1001', -3, 'others', 250, 'خصم مخالفة مرورية لسيارة المنشأة'],
];

/** Advances: [employee ide, date offset, amount, monthly deduction, start offset, end offset]. */
export const ADVANCES = [
  ['EMP-1003', -30, 3000, 500, 0, 180],
  ['EMP-1004', -25, 1500, 300, 5, 155],
  ['EMP-1005', -18, 1000, 250, 12, 132],
  ['EMP-1007', -10, 2000, 400, 20, 170],
  ['EMP-1006', -4, 1200, 300, 26, 146],
];

/** Social insurance plans: name, employee share %, company share %. */
export const INSURANCE_PLANS = [
  {
    name: 'التأمينات للموظفين السعوديين',
    employee_share: 9.75,
    company_share: 11.75,
  },
  {
    name: 'الأخطار المهنية لغير السعوديين',
    employee_share: 0,
    company_share: 2,
  },
  {
    name: 'نظام ساند للتعطل عن العمل',
    employee_share: 0.75,
    company_share: 0.75,
  },
];

/** End of service: [employee ide, reason, day offset, amount, note]. */
export const END_OF_SERVICE = [
  ['EMP-1007', 'contract_ended', 60, 4000, 'انتهاء العقد المؤقت بنهاية الموسم'],
  ['EMP-1005', 'resignation', 45, 1650, 'استقالة بعد إكمال سنتين ونصف'],
];

/** Custody: employee ide (or a name), cash amount, items. */
export const CUSTODY = [
  {
    employee: 'EMP-1001',
    date: -20,
    place: 'مكتب الإدارة - العمارية',
    cash: true,
    amount: 5000,
    items: [
      {
        address: 'سلفة نثرية للتشغيل',
        quantity: 1,
        description: 'مصاريف تشغيلية يومية',
        notes: 'تُسوى بنهاية الشهر',
      },
    ],
  },
  {
    employee: 'EMP-1004',
    date: -18,
    place: 'مستودع أبحر',
    cash: false,
    items: [
      {
        address: 'حقيبة عدة صيانة',
        quantity: 1,
        description: 'عدة يدوية كاملة',
        notes: '',
      },
      {
        address: 'مثقاب كهربائي',
        quantity: 1,
        description: 'ماركة بوش',
        notes: 'بحالة جيدة',
      },
    ],
  },
  {
    employee: 'EMP-1003',
    date: -15,
    place: 'استقبال شقق الروضة',
    cash: false,
    items: [
      {
        address: 'جهاز لابتوب',
        quantity: 1,
        description: 'لينوفو ثينك باد',
        notes: 'للحجوزات',
      },
      {
        address: 'طابعة فواتير',
        quantity: 1,
        description: 'طابعة حرارية',
        notes: '',
      },
    ],
  },
  {
    employee: 'EMP-1006',
    date: -9,
    place: 'مكتب الحجوزات',
    cash: true,
    amount: 1500,
    items: [
      {
        address: 'عهدة صندوق الاستقبال',
        quantity: 1,
        description: 'نقدية لتسليم مبالغ التأمين',
        notes: '',
      },
    ],
  },
  {
    employee: 'EMP-1005',
    date: -7,
    place: 'شاليهات أبحر',
    cash: false,
    items: [
      {
        address: 'مكنسة كهربائية صناعية',
        quantity: 2,
        description: 'كارتشر',
        notes: '',
      },
      {
        address: 'عربة تنظيف',
        quantity: 1,
        description: 'عربة بثلاثة أدراج',
        notes: '',
      },
    ],
  },
  {
    name: 'يوسف المطرفي',
    job: 'سائق متعاقد',
    date: -3,
    place: 'فلل النخيل',
    cash: false,
    items: [
      {
        address: 'مفتاح سيارة الخدمات',
        quantity: 1,
        description: 'هايلكس موديل 2023',
        notes: 'لوحة أ ب ج 1234',
      },
    ],
  },
];

/**
 * Sales e-invoices: customer, lines of products for sale (the API needs a product on every
 * line), paid amount (or 'full').
 */
export const E_INVOICES = [
  {
    customer: 'C2',
    type: 'tax',
    date: -17,
    items: [
      { product: 'HSP-001', quantity: 12 },
      { product: 'HSP-003', quantity: 3 },
    ],
    pay: 'full',
  },
  {
    customer: 'C6',
    type: 'tax',
    date: -12,
    items: [
      { product: 'LIN-002', quantity: 10 },
      { product: 'HSP-001', quantity: 4 },
    ],
    pay: 300,
  },
  {
    customer: 'C1',
    type: 'simplified',
    date: -10,
    items: [
      { product: 'HSP-003', quantity: 2 },
      { product: 'LIN-002', quantity: 3 },
    ],
    pay: 'full',
  },
  {
    customer: 'C3',
    type: 'simplified',
    date: -6,
    items: [
      { product: 'HSP-002', quantity: 6 },
      { product: 'HSP-003', quantity: 1 },
    ],
    pay: 0,
  },
  {
    customer: 'C4',
    type: 'simplified',
    date: -4,
    items: [
      { product: 'HSP-002', quantity: 10 },
      { product: 'HSP-001', quantity: 2 },
    ],
    pay: 'full',
  },
  {
    customer: 'C5',
    type: 'simplified',
    date: -1,
    items: [{ product: 'LIN-002', quantity: 2 }],
    pay: 0,
  },
];
