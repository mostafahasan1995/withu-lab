import { describe, expect, it } from "vitest";
import {
  backendLookups,
  backendProperty,
  backendPropertiesPage,
  backendUnitDetails,
  BATHROOMS_ID,
  BEDROOMS_ID,
  CATEGORY_ID,
  ENTRY_ID,
  formOf,
  POOL_ID,
  PROPERTY_ID,
  SMOKE_ID,
  TYPE_ID,
  UNIT_ID,
  validProperty,
  validUnit,
  WIFI_ID,
} from "@/test/business-properties";
import {
  editUnitHref,
  newUnitHref,
  noPropertyFilters,
  parsePropertyFilters,
  parseSaved,
  parseUnitParam,
  propertiesBackendQuery,
  propertiesHref,
  propertyHref,
} from "./properties";
import {
  backendFailure,
  parsePropertyForm,
  parseUnitForm,
  propertyCreateBody,
  propertyFormValues,
  propertyUpdateBody,
  PROPERTY_BACKEND_FIELDS,
  unitCreateBody,
  unitFormValues,
  unitUpdateBody,
  UNIT_BACKEND_FIELDS,
} from "./properties-form";
import {
  cityNamesOf,
  createdIdsOf,
  propertyRowsOf,
  toPropertyDetails,
  toUnitDetails,
  toUnitLookups,
  unitStateOf,
} from "./properties-map";

describe("properties filters and links", () => {
  it("reads the URL and drops what is invalid", () => {
    expect(parsePropertyFilters({ search: "  أريج ", status: "wait", page: "2" })).toEqual({
      search: "أريج",
      status: "wait",
      page: 2,
    });
    expect(parsePropertyFilters({ status: "accept", page: "-3", search: "   " })).toEqual(
      noPropertyFilters,
    );
    expect(parseSaved({ saved: "unit_created" })).toBe("unit_created");
    expect(parseSaved({ saved: "deleted" })).toBeNull();
    expect(parseUnitParam({ unit: UNIT_ID })).toBe(UNIT_ID);
    expect(parseUnitParam({ unit: "1 OR 1" })).toBeNull();
  });

  it("builds the backend query and the page links", () => {
    expect(propertiesBackendQuery({ search: "أريج", status: "wait", page: 2 })).toBe(
      "page=2&per_page=10&search=%D8%A3%D8%B1%D9%8A%D8%AC&status=wait",
    );
    expect(propertiesBackendQuery(noPropertyFilters)).toBe("page=1&per_page=10");
    expect(propertiesHref(noPropertyFilters)).toBe("/business/properties");
    expect(
      propertiesHref({ search: null, status: "active", page: 3 }, { saved: "unit_updated" }),
    ).toBe("/business/properties?status=active&page=3&saved=unit_updated");
    expect(propertyHref(PROPERTY_ID)).toBe(`/business/properties/${PROPERTY_ID}`);
    expect(propertyHref(PROPERTY_ID, { unit: UNIT_ID })).toBe(
      `/business/properties/${PROPERTY_ID}?unit=${UNIT_ID}`,
    );
    expect(newUnitHref(PROPERTY_ID)).toBe(`/business/properties/${PROPERTY_ID}/units/new`);
    expect(editUnitHref(PROPERTY_ID, UNIT_ID)).toBe(
      `/business/properties/${PROPERTY_ID}/units/${UNIT_ID}/edit`,
    );
  });
});

describe("properties mapping", () => {
  it("maps a page of properties with their units; bad rows are dropped", () => {
    const rows = propertyRowsOf(
      { ...backendPropertiesPage, data: [backendProperty, { name: "no id" }, "x"] },
      "ar",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: PROPERTY_ID,
      code: "1",
      name: "منتجع أريج",
      city: "الرياض",
      neighborhood: "الملقا",
    });
    expect(rows[0]!.units).toEqual([
      {
        id: UNIT_ID,
        code: "1",
        unitNumber: "101",
        title: "شاليه أريج ١",
        category: "Chalet",
        unitType: "Whole unit",
        guests: 6,
        price: 650,
        rent: "day",
        state: "active",
        cover: null,
      },
      expect.objectContaining({
        state: "wait",
        price: 300,
        rent: "hour",
        guests: 2,
        unitNumber: "B-2",
      }),
    ]);
  });

  it("shows pending, refused, inactive and unfinished units", () => {
    expect(unitStateOf({ status: "wait", is_complete: 1 })).toBe("wait");
    expect(unitStateOf({ status: "refuse", is_complete: 1 })).toBe("refuse");
    expect(unitStateOf({ status: "inactive", is_complete: 1 })).toBe("inactive");
    expect(unitStateOf({ status: "active", is_complete: 0 })).toBe("draft");
    expect(unitStateOf({ status: "unknown" })).toBe("wait");
  });

  it("shows the machine translation and keeps the saved text for the form", () => {
    const row = { ...backendProperty, translated_data: { name: "Areej Resort" } };
    const details = toPropertyDetails(row, "en")!;
    expect(details.name).toBe("Areej Resort");
    expect(details.raw.name).toBe("منتجع أريج");
    expect(details.location).toMatchObject({ city: "الرياض", zipCode: "13521", lat: "24.8" });
    expect(details.units[0]).toMatchObject({
      hosting: "Entire place",
      amenities: 2,
      unitNumber: "101",
    });
    expect(details.units[1]).toMatchObject({ state: "wait", amenities: 0 });
    expect(toPropertyDetails({ name: "x" }, "ar")).toBeNull();
  });

  it("maps a unit with its price, rooms, amenities and times", () => {
    const unit = toUnitDetails(backendUnitDetails, "ar")!;
    expect(unit).toMatchObject({
      id: UNIT_ID,
      propertyId: PROPERTY_ID,
      propertyName: "منتجع أريج",
      categoryId: CATEGORY_ID,
      unitTypeId: TYPE_ID,
      entryMethodId: ENTRY_ID,
      reservationType: "auto",
      guests: 6,
      price: 650,
      rent: "day",
      deposit: 20,
      checkIn: "16:00",
      checkOut: "12:00",
      houseRules: "ممنوع التدخين.",
      state: "active",
      adminMessage: null,
    });
    expect(unit.rooms).toEqual([{ id: BEDROOMS_ID, name: "Bedrooms", count: 2 }]);
    expect(unit.amenities).toEqual([
      { id: WIFI_ID, name: "Wi-Fi", group: "feature" },
      { id: SMOKE_ID, name: "Smoke detector", group: "safety_element" },
    ]);
  });

  it("shows each unit with its cover photo and each property with its first unit's", () => {
    const cover = "images/PropertySection/Unit/cover_20261128120000_a1b2c3.jpg";
    const pool = "images/PropertySection/Unit/pool_20261128120001_d4e5f6.webp";
    const page = {
      ...backendPropertiesPage,
      data: [
        {
          ...backendProperty,
          units: [
            { ...backendProperty.units[0], "main-image": null, images: [] },
            { ...backendProperty.units[1], "main-image": null, images: [{ id: "i1", url: pool }] },
          ],
        },
      ],
    };
    const [row] = propertyRowsOf(page, "ar");
    expect(row!.units.map((u) => u.cover)).toEqual([null, `/media/${pool}`]);
    expect(row!.cover).toBe(`/media/${pool}`);
    expect(propertyRowsOf(backendPropertiesPage, "ar")[0]!.cover).toBeNull();

    const details = toPropertyDetails(
      { ...backendProperty, units: [{ ...backendProperty.units[0], "main-image": cover }] },
      "ar",
    )!;
    expect(details.units[0]!.cover).toBe(`/media/${cover}`);

    const unit = toUnitDetails(
      {
        ...backendUnitDetails,
        "main-image": cover,
        images: [
          { id: "i1", url: pool, video: null },
          { id: "i2", url: null, video: "images/PropertySection/Unit/videos/v.mp4" },
        ],
      },
      "ar",
    )!;
    expect(unit.cover).toBe(`/media/${cover}`);
    expect(unit.photos).toEqual([{ id: "i1", src: `/media/${pool}` }]);
    expect(toUnitDetails(backendUnitDetails, "ar")).toMatchObject({ cover: null, photos: [] });
  });

  it("maps the unit form lookups and the city suggestions", () => {
    const lookups = toUnitLookups(backendLookups);
    expect(lookups.categories.map((o) => o.name)).toEqual(["Chalet", "Villa"]);
    expect(lookups.unitTypes.map((o) => o.name)).toEqual(["Whole unit", "Room"]);
    expect(lookups.hostings).toHaveLength(1);
    expect(lookups.entryMethods).toEqual([{ id: ENTRY_ID, name: "Reception" }]);
    // Rooms of every unit type, each once.
    expect(lookups.rooms.map((o) => o.id)).toEqual([BEDROOMS_ID, BATHROOMS_ID]);
    expect(lookups.amenities.map((a) => `${a.group}:${a.name}`)).toEqual([
      "feature:Wi-Fi",
      "feature:Swimming pool",
      "safety_element:Smoke detector",
    ]);
    expect(toUnitLookups(null).categories).toEqual([]);
    expect(cityNamesOf({ cities: [{ name: "الرياض" }, { name: "الرياض" }, { id: 3 }] })).toEqual([
      "الرياض",
    ]);
    expect(createdIdsOf({ property: { id: PROPERTY_ID } })).toEqual({
      propertyId: PROPERTY_ID,
      unitId: null,
    });
  });
});

describe("property form", () => {
  it("accepts a valid property and builds the backend bodies", () => {
    const parsed = parsePropertyForm(formOf(validProperty));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.name).toBe("منتجع النخبة");
    expect(propertyCreateBody(parsed.data)).toEqual({
      num_step: 1,
      nameProperty: "منتجع النخبة",
      descriptionProperty: "منتجع هادئ.",
      is_complete_property: 1,
      location: {
        city: "جدة",
        neighborhood: "الشاطئ",
        street: "",
        building: "7",
        zip_code: "23511",
        lat: "21.54",
        lng: "39.17",
      },
    });
    const update = propertyUpdateBody({ ...parsed.data, lat: "", lng: "" });
    expect(update).not.toHaveProperty("num_step");
    expect(update.location).not.toHaveProperty("lat");
  });

  it("marks missing and wrong fields and keeps the typed values", () => {
    const parsed = parsePropertyForm(
      formOf({
        ...validProperty,
        name: " ",
        city: "",
        lat: "91",
        lng: "east",
        zipCode: "1".repeat(21),
      }),
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.state.error).toBe("invalid");
    expect(parsed.state.fieldErrors).toEqual({
      name: { code: "required" },
      city: { code: "required" },
      zipCode: { code: "too_long" },
      lat: { code: "max" },
      lng: { code: "number" },
    });
    expect(parsed.state.values).toMatchObject({ lng: "east", description: "منتجع هادئ." });
  });
});

describe("unit form", () => {
  it("accepts a valid unit and builds the create and update bodies", () => {
    const parsed = parseUnitForm(formOf(validUnit));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const fields = {
      num_unit: "102",
      unit_category_id: CATEGORY_ID,
      unit_type_id: TYPE_ID,
      entry_method_id: ENTRY_ID,
      reservation_type: "auto",
      num_person_guest: 4,
      price: 750,
      type: "day",
      deposit: "150.5",
      access_time: "15:00",
      leaving_time: "11:00",
      house_rules: "",
      features: [WIFI_ID, POOL_ID],
      mainInfo: [{ id: BEDROOMS_ID, count: 2 }],
    };
    expect(unitCreateBody(parsed.data, PROPERTY_ID)).toEqual({
      num_step: 1,
      property_id: PROPERTY_ID,
      is_complete_unit: 1,
      nameUnit: "شاليه البحر",
      descriptionUnit: "",
      ...fields,
    });
    expect(unitUpdateBody(parsed.data, UNIT_ID)).toEqual({
      unit_id: UNIT_ID,
      title: "شاليه البحر",
      description: "",
      ...fields,
    });
  });

  it("leaves out empty choices and rooms without a unit type", () => {
    const parsed = parseUnitForm(
      formOf({
        ...validUnit,
        unitTypeId: "",
        categoryId: "",
        deposit: "",
        features: [],
        [`room.${BEDROOMS_ID}`]: "0",
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const body = unitUpdateBody(parsed.data, UNIT_ID);
    for (const key of ["unit_type_id", "unit_category_id", "deposit", "mainInfo"]) {
      expect(body).not.toHaveProperty(key);
    }
    // An empty list clears the amenities.
    expect(body.features).toEqual([]);
  });

  it("checks the backend rules: integers, H:i times, choices and the unit type for rooms", () => {
    const parsed = parseUnitForm(
      formOf({
        ...validUnit,
        title: "",
        unitNumber: " ",
        checkIn: "",
        price: "99.5",
        guests: "0",
        rent: "week",
        reservationType: "",
        checkOut: "25:00",
        deposit: "-1",
        categoryId: "chalet",
        unitTypeId: "",
        features: [WIFI_ID, "pool"],
        [`room.${BEDROOMS_ID}`]: "abc",
        [`room.${BATHROOMS_ID}`]: "3",
      }),
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.state.fieldErrors).toEqual({
      title: { code: "required" },
      unitNumber: { code: "required" },
      checkIn: { code: "required" },
      price: { code: "integer" },
      guests: { code: "min" },
      rent: { code: "invalid" },
      reservationType: { code: "invalid" },
      checkOut: { code: "time" },
      deposit: { code: "min" },
      categoryId: { code: "invalid" },
      features: { code: "invalid" },
      [`room.${BEDROOMS_ID}`]: { code: "integer" },
      unitTypeId: { code: "type_for_rooms" },
    });
    expect(parsed.state.values).toMatchObject({ price: "99.5", features: [WIFI_ID, "pool"] });
  });
});

describe("unit form: QA rules (B1, B4, B5, B9)", () => {
  it("needs a letter in the name, the unit number, check-in and check-out", () => {
    const parsed = parseUnitForm(
      formOf({ ...validUnit, title: "..", unitNumber: "", checkIn: "", checkOut: "" }),
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.state.fieldErrors).toEqual({
      title: { code: "letters" },
      unitNumber: { code: "required" },
      checkIn: { code: "required" },
      checkOut: { code: "required" },
    });
  });

  it("saves room counts of a unit without a type with the type that has every room", () => {
    const parsed = parseUnitForm(
      formOf({ ...validUnit, unitTypeId: "", roomsTypeId: TYPE_ID, [`room.${BEDROOMS_ID}`]: "3" }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(unitUpdateBody(parsed.data, UNIT_ID)).toMatchObject({
      num_unit: "102",
      unit_type_id: TYPE_ID,
      mainInfo: [{ id: BEDROOMS_ID, count: 3 }],
    });
    // No rooms: the unit keeps having no type.
    const none = parseUnitForm(
      formOf({ ...validUnit, unitTypeId: "", roomsTypeId: TYPE_ID, [`room.${BEDROOMS_ID}`]: "" }),
    );
    expect(none.ok && unitUpdateBody(none.data, UNIT_ID)).not.toHaveProperty("unit_type_id");
  });

  it("names and address lines of a property need a letter", () => {
    const parsed = parsePropertyForm(
      formOf({ ...validProperty, name: "..", city: "12", street: "." }),
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.state.fieldErrors).toEqual({
      name: { code: "letters" },
      city: { code: "letters" },
      street: { code: "letters" },
    });
    expect(parsePropertyForm(formOf({ ...validProperty, street: "شارع 9" })).ok).toBe(true);
  });
});

describe("backend failures", () => {
  it("shows a 400 message as it is and 422 errors next to their fields", () => {
    expect(
      backendFailure(400, { success: false, message: "The price must be an integer." }, {}),
    ).toEqual({ error: "backend", message: "The price must be an integer." });
    expect(
      backendFailure(
        422,
        {
          message: "x",
          errors: {
            nameUnit: ["الاسم مطلوب."],
            "features.1": ["The selected features.1 is invalid."],
            num_step: ["The num step field is required."],
          },
        },
        UNIT_BACKEND_FIELDS,
      ),
    ).toEqual({
      error: "backend",
      fieldErrors: {
        title: { text: "الاسم مطلوب." },
        features: { text: "The selected features.1 is invalid." },
      },
      message: "The num step field is required.",
    });
    expect(
      backendFailure(422, { errors: { "location.city": ["City?"] } }, PROPERTY_BACKEND_FIELDS)
        .fieldErrors,
    ).toEqual({ city: { text: "City?" } });
  });

  it("maps the other statuses", () => {
    expect(backendFailure(0, null, {})).toEqual({ error: "unavailable" });
    expect(backendFailure(401, null, {})).toEqual({ error: "session" });
    expect(backendFailure(404, null, {})).toEqual({ error: "not_found" });
    expect(backendFailure(429, null, {})).toEqual({ error: "rate_limited" });
    expect(backendFailure(500, { message: "boom" }, {})).toEqual({ error: "unavailable" });
  });
});

describe("form values", () => {
  it("fills the property form from the saved values", () => {
    const details = toPropertyDetails(
      { ...backendProperty, translated_data: { name: "Areej Resort" } },
      "en",
    )!;
    expect(propertyFormValues(details)).toEqual({
      name: "منتجع أريج",
      description: "منتجع عائلي بثلاث وحدات.",
      city: "الرياض",
      neighborhood: "الملقا",
      street: "طريق الملك فهد",
      building: "12",
      zipCode: "13521",
      lat: "24.8",
      lng: "46.6",
    });
    expect(propertyFormValues(null).name).toBe("");
  });

  it("fills the unit form from a unit, and with defaults for a new one", () => {
    const values = unitFormValues(toUnitDetails(backendUnitDetails, "ar"));
    expect(values).toMatchObject({
      title: "شاليه أريج ١",
      categoryId: CATEGORY_ID,
      guests: "6",
      price: "650",
      rent: "day",
      deposit: "20",
      checkIn: "16:00",
      features: [WIFI_ID, SMOKE_ID],
      [`room.${BEDROOMS_ID}`]: "2",
    });
    expect(unitFormValues(null)).toMatchObject({
      reservationType: "auto",
      rent: "day",
      price: "",
      features: [],
    });
  });
});
