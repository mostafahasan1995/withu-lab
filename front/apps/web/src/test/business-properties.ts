/**
 * Backend-shaped rows of the properties tests, as withunew-back's UnitPresenter answers them
 * (`GET /business/property`, `/business/property/show/:id`, `/business/unit/show/:id`,
 * `/business/allFeatures`). Test data only; the pages never show sample properties.
 */

export const PROPERTY_ID = "6d0bf4bd-fba0-41cc-9b2e-378f8cc70804";
export const UNIT_ID = "0b6c1c9e-0000-4000-8000-000000000011";
export const UNIT_2_ID = "0b6c1c9e-0000-4000-8000-000000000012";
export const CATEGORY_ID = "b25930d8-d5d2-4ef5-961b-1bfc9f9d9350";
export const TYPE_ID = "ccdaed4e-3d90-4183-be76-7ec80c495a26";
export const HOSTING_ID = "ae1c8c6c-426c-481a-9cb6-96792bd55f8c";
export const ENTRY_ID = "a818d5eb-4dfa-4807-9c75-5e30ee51680c";
export const WIFI_ID = "94868a2c-4d84-4211-bac6-63aed33258d0";
export const POOL_ID = "bc219077-e0d0-45af-a040-51a96fb28ce2";
export const SMOKE_ID = "52ec5830-5c39-4287-90e7-97a57d2faefc";
export const BEDROOMS_ID = "5a6014e3-3112-4a06-962b-017a428c28e1";
export const BATHROOMS_ID = "821f2706-e9e0-4d0b-817f-f294348c8eab";

const location = {
  id: "1f0c1c9e-0000-4000-8000-000000000001",
  city: "الرياض",
  neighborhood: "الملقا",
  street: "طريق الملك فهد",
  building: "12",
  zip_code: "13521",
  lat: "24.8",
  lng: "46.6",
  translated_data: null,
};

export const backendUnit = {
  id: UNIT_ID,
  unique_id: "1",
  // The owner's own unit number: an integer when it is only digits.
  num_unit: 101,
  property_id: PROPERTY_ID,
  title: "شاليه أريج ١",
  description: "شاليه بمسبح خاص وغرفتي نوم.",
  status: "active",
  is_complete: 1,
  num_person_guest: 6,
  reservation_type: "auto",
  category: { id: CATEGORY_ID, name: "Chalet" },
  unit_type: { id: TYPE_ID, name: "Whole unit" },
  type_hosting: { id: HOSTING_ID, name: "Entire place" },
  price: { id: "p1", price: "650", type: "day", unit_id: UNIT_ID },
  features: [
    { id: WIFI_ID, name: "Wi-Fi", type: "feature" },
    { id: SMOKE_ID, name: "Smoke detector", type: "safety_element" },
  ],
  translated_data: null,
};

export const backendPendingUnit = {
  ...backendUnit,
  id: UNIT_2_ID,
  unique_id: "4",
  num_unit: "B-2",
  title: "استوديو الحديقة",
  status: "wait",
  num_person_guest: 2,
  price: { id: "p2", price: "300", type: "hour", unit_id: UNIT_2_ID },
  features: [],
};

export const backendProperty = {
  id: PROPERTY_ID,
  unique_id: "1",
  name: "منتجع أريج",
  description: "منتجع عائلي بثلاث وحدات.",
  is_complete: 1,
  user_id: "u1",
  translated_data: null,
  location,
  units: [backendUnit, backendPendingUnit],
};

export const backendPropertiesPage = {
  current_page: 1,
  data: [backendProperty],
  last_page: 1,
  per_page: 10,
  total: 1,
};

export const backendUnitDetails = {
  ...backendUnit,
  unit_category_id: CATEGORY_ID,
  unit_type_id: TYPE_ID,
  type_hosting_id: HOSTING_ID,
  entry_method_id: ENTRY_ID,
  // A percent of the booking total (backend price engine).
  deposit: "20",
  access_time: "16:00:00",
  leaving_time: "12:00:00",
  house_rules: "ممنوع التدخين.",
  message_of_admin: null,
  get_main_infofor_unit: [{ id: BEDROOMS_ID, name: "Bedrooms", image: null, count: 2 }],
  property: {
    id: PROPERTY_ID,
    name: "منتجع أريج",
    is_complete: 1,
    translated_data: null,
    location,
  },
};

export const backendLookups = {
  features: [
    { id: WIFI_ID, name: "Wi-Fi", type: "feature" },
    { id: POOL_ID, name: "Swimming pool", type: "feature" },
  ],
  exceptional: [],
  safety_element: [{ id: SMOKE_ID, name: "Smoke detector", type: "safety_element" }],
  unit_types: [
    {
      id: TYPE_ID,
      name: "Whole unit",
      main_infos: [
        { id: BEDROOMS_ID, name: "Bedrooms", image: null },
        { id: BATHROOMS_ID, name: "Bathrooms", image: null },
      ],
    },
    {
      id: "51d0479a-3b9b-4a3a-bf52-989091c5fee3",
      name: "Room",
      main_infos: [{ id: BEDROOMS_ID, name: "Bedrooms" }],
    },
  ],
  category: [
    { id: CATEGORY_ID, name: "Chalet" },
    { id: "9a1041e4-ffef-42a8-8abf-a400e486d4ae", name: "Villa" },
  ],
  hosting_type: [{ id: HOSTING_ID, name: "Entire place" }],
  entryMethods: [{ id: ENTRY_ID, name: "Reception" }],
  property: [{ id: PROPERTY_ID, name: "منتجع أريج" }],
};

/** FormData of a form post; arrays become repeated fields (checkboxes). */
export function formOf(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (Array.isArray(value)) value.forEach((v) => data.append(name, v));
    else data.set(name, value);
  }
  return data;
}

export const validProperty = {
  name: "  منتجع النخبة ",
  description: "منتجع هادئ.",
  city: "جدة",
  neighborhood: "الشاطئ",
  street: "",
  building: "7",
  zipCode: "23511",
  lat: "21.54",
  lng: "39.17",
};

export const validUnit = {
  title: "شاليه البحر",
  unitNumber: "102",
  description: "",
  categoryId: CATEGORY_ID,
  unitTypeId: TYPE_ID,
  hostingId: "",
  entryMethodId: ENTRY_ID,
  reservationType: "auto",
  guests: "4",
  price: "750",
  rent: "day",
  deposit: "150.5",
  checkIn: "15:00",
  checkOut: "11:00:00",
  houseRules: "",
  features: [WIFI_ID, POOL_ID],
  [`room.${BEDROOMS_ID}`]: "2",
  [`room.${BATHROOMS_ID}`]: "0",
};
