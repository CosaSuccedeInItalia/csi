import { z } from 'zod';

const position = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
const ring = z
  .array(position)
  .min(4)
  .refine((points) => {
    const [x, y] = points[0]!;
    const [lastX, lastY] = points.at(-1)!;
    return x === lastX && y === lastY;
  });
const polygon = z.array(ring).min(1);
const municipalityGeometry = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Polygon'), coordinates: polygon }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(polygon).min(1) }),
]);
const officialUrl = z.url({ protocol: /^https?$/ });
const detailsUrl = z.url({ protocol: /^https$/ });
const evidenceLevel = z.enum([
  'archive_acquired',
  'official_page_acquired',
  'manual_reviewed',
  'direct_reconfirmed',
]);
const provenanceRecord = z.object({
  level: evidenceLevel,
  date: z.iso.date().optional(),
  sourceUrl: detailsUrl,
  sourceSection: z.string().min(1).optional(),
  acquisitionMethod: z.string().min(1).optional(),
  verificationMethod: z.string().min(1).optional(),
  acquiredOn: z.iso.date().optional(),
  verifiedOn: z.iso.date().optional(),
});
const fieldProvenance = provenanceRecord.optional();
const hostMunicipalityReference = z.object({
  istatCode: z.string().regex(/^\d{6}$/),
  name: z.string().min(1),
  officeId: z.string().min(1).optional(),
});
const officeLocation = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('declared'),
    value: z.string().min(1),
    sourceUrl: detailsUrl,
    sourceSection: z.string().min(1).optional(),
    provenance: provenanceRecord,
    hostMunicipality: hostMunicipalityReference.optional(),
  }),
  z.object({
    status: z.literal('not_declared'),
    sourceUrl: detailsUrl,
    sourceSection: z.string().min(1).optional(),
    provenance: provenanceRecord,
  }),
  z.object({
    status: z.literal('ambiguous'),
    sourceUrl: detailsUrl,
    sourceSection: z.string().min(1).optional(),
    note: z.string().min(1),
    provenance: provenanceRecord,
  }),
]);
const officeContact = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('address'),
    label: z.string().min(1),
    value: z.string().min(1),
    sourceUrl: detailsUrl,
    consultedOn: z.iso.date().optional(),
    provenance: fieldProvenance,
    qualification: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('phone'),
    label: z.string().min(1),
    value: z.string().min(1),
    sourceUrl: detailsUrl,
    consultedOn: z.iso.date().optional(),
    provenance: fieldProvenance,
    qualification: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('email'),
    label: z.string().min(1),
    value: z.email(),
    sourceUrl: detailsUrl,
    consultedOn: z.iso.date().optional(),
    provenance: fieldProvenance,
    qualification: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('pec'),
    label: z.string().min(1),
    value: z.email(),
    sourceUrl: detailsUrl,
    consultedOn: z.iso.date().optional(),
    provenance: fieldProvenance,
    qualification: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('website'),
    label: z.string().min(1),
    value: detailsUrl,
    sourceUrl: detailsUrl,
    consultedOn: z.iso.date().optional(),
    provenance: fieldProvenance,
    qualification: z.string().min(1).optional(),
  }),
]);
const openingHoursGroup = z.object({
  label: z.string().min(1),
  schedule: z.array(z.string().min(1)).min(1),
  appointmentRequired: z.boolean().optional(),
  bookingUrl: detailsUrl.optional(),
  sourceUrl: detailsUrl,
  consultedOn: z.iso.date().optional(),
  provenance: fieldProvenance,
  reviewNote: z
    .object({
      value: z.string().min(1),
      sourceUrl: detailsUrl,
      consultedOn: z.iso.date().optional(),
      provenance: fieldProvenance,
    })
    .optional(),
});
const officeService = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  sourceUrl: detailsUrl,
  consultedOn: z.iso.date().optional(),
  provenance: fieldProvenance,
  location: officeLocation.optional(),
  contacts: z.array(officeContact).min(1).optional(),
  openingHours: z.array(openingHoursGroup).min(1).optional(),
  access: z
    .array(
      z.object({
        value: z.string().min(1),
        sourceUrl: detailsUrl,
        consultedOn: z.iso.date().optional(),
        provenance: fieldProvenance,
      }),
    )
    .min(1)
    .optional(),
});
const officeDetails = z
  .object({
    verifiedOn: z.iso.date().optional(),
    provenance: fieldProvenance,
    openingHours: z.array(openingHoursGroup).min(1).optional(),
    contacts: z.array(officeContact).min(1).optional(),
    services: z.array(officeService).min(1).optional(),
    access: z
      .array(
        z.object({
          value: z.string().min(1),
          sourceUrl: detailsUrl,
          consultedOn: z.iso.date().optional(),
          provenance: fieldProvenance,
        }),
      )
      .min(1)
      .optional(),
  })
  .refine(
    ({ verifiedOn, openingHours, contacts, services, access }) =>
      Boolean(
        verifiedOn ||
        openingHours?.length ||
        contacts?.length ||
        services?.length ||
        access?.length,
      ),
    { message: 'I dettagli della sede non possono essere vuoti' },
  );
const generalContacts = z
  .object({
    verifiedOn: z.iso.date().optional(),
    provenance: fieldProvenance,
    contacts: z.array(officeContact).min(1),
  })
  .optional();

export const municipalMapSchema = z
  .object({
    istatCode: z.string().regex(/^\d{6}$/),
    boundary: municipalityGeometry,
    districts: z
      .array(z.object({ name: z.string().min(1), geometry: municipalityGeometry }))
      .optional(),
    generalContacts,
    offices: z.array(
      z
        .object({
          id: z.string().min(1),
          name: z.string().min(1),
          category: z.enum(['municipio', 'anagrafe', 'sede-comunale', 'ufficio']),
          address: z.string().min(1).optional(),
          location: officeLocation.optional(),
          provenance: fieldProvenance,
          addressSourceId: z.string().min(1).optional(),
          addressConsultedOn: z.iso.date().optional(),
          addressProvenance: fieldProvenance,
          isMainOffice: z.boolean().optional(),
          addressNote: z.string().min(1).max(300).optional(),
          longitude: z.number().min(-180).max(180).optional(),
          latitude: z.number().min(-90).max(90).optional(),
          sourceId: z.string().min(1),
          locationSourceId: z.string().min(1).optional(),
          mapTargetId: z.string().min(1).optional(),
          locationPrecision: z
            .enum(['interpolated', 'street', 'locality', 'building', 'address', 'entrance'])
            .optional(),
          url: officialUrl.optional(),
          details: officeDetails.optional(),
        })
        .refine((office) => Boolean(office.address || office.location), {
          message: 'Indirizzo o stato della sede richiesto',
          path: ['location'],
        }),
    ),
    sources: z
      .array(
        z.object({
          id: z.string().min(1),
          kind: z.enum(['boundary', 'offices', 'districts']),
          name: z.string().min(1),
          url: officialUrl,
          license: z.string().min(1),
          licenseUrl: officialUrl,
          referenceDate: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).nullable(),
        }),
      )
      .min(1),
  })
  .refine(
    ({ istatCode, offices, sources }) =>
      new Set(sources.map(({ id }) => id)).size === sources.length &&
      new Set(offices.map(({ id }) => id)).size === offices.length &&
      sources.some(({ kind }) => kind === 'boundary') &&
      offices.every(
        ({ longitude, latitude }) => (longitude === undefined) === (latitude === undefined),
      ) &&
      offices.every(
        ({ locationPrecision, locationSourceId, longitude }) =>
          !locationPrecision || (locationSourceId !== undefined && longitude !== undefined),
      ) &&
      offices.every(({ sourceId }) =>
        sources.some(({ id, kind }) => id === sourceId && kind === 'offices'),
      ) &&
      offices.every(
        ({ addressSourceId }) =>
          !addressSourceId ||
          sources.some(({ id, kind }) => id === addressSourceId && kind === 'offices'),
      ) &&
      offices.every(
        ({ sourceId, locationSourceId }) =>
          !locationSourceId ||
          (locationSourceId !== sourceId &&
            sources.some(({ id, kind }) => id === locationSourceId && kind === 'offices')),
      ) &&
      offices.every(
        ({ id, mapTargetId, longitude, latitude }) =>
          !mapTargetId ||
          (mapTargetId !== id &&
            offices.some(
              (target) =>
                target.id === mapTargetId &&
                target.longitude !== undefined &&
                target.latitude !== undefined &&
                ((longitude === undefined && latitude === undefined) ||
                  (longitude === target.longitude && latitude === target.latitude)),
            )),
      ) &&
      offices.every(
        ({ location, longitude, latitude, mapTargetId }) =>
          location?.status !== 'declared' ||
          !location.hostMunicipality ||
          location.hostMunicipality.istatCode === istatCode ||
          (longitude === undefined && latitude === undefined && mapTargetId === undefined),
      ),
  );

export type MunicipalMapData = z.infer<typeof municipalMapSchema>;
export type Office = MunicipalMapData['offices'][number];
export type OfficeContact = z.infer<typeof officeContact>;
export type OfficeProvenance = NonNullable<Office['provenance']>;
export type OfficeLocation = NonNullable<Office['location']>;
export type HostMunicipalityReference = z.infer<typeof hostMunicipalityReference>;
export type OfficeCategory = Office['category'];

export const officeCategoryLabels: Record<OfficeCategory, string> = {
  municipio: 'Municipio',
  anagrafe: 'Anagrafe',
  'sede-comunale': 'Sede comunale',
  ufficio: 'Ufficio',
};

export const officeLocationLabels = {
  interpolated: 'Posizione stimata tra civici vicini',
  street: 'Posizione indicativa sulla via',
  locality: 'Posizione indicativa nella località',
  building: 'Posizione associata all’edificio. Ingresso non verificato',
  address: 'Coordinate associate al civico; ingresso non verificato',
  entrance: 'Ingresso mappato',
} satisfies Record<NonNullable<Office['locationPrecision']>, string>;

export function officeLocationDisclosure(office: Pick<Office, 'address' | 'location'>) {
  if (office.address) return office.address;
  if (office.location?.status === 'not_declared')
    return 'Indirizzo non riportato nella pagina consultata';
  if (office.location?.status === 'ambiguous') return 'Ubicazione da verificare';
  return 'Indirizzo non disponibile';
}

export function hasOfficeCoordinates(
  office: Office,
): office is Office & { longitude: number; latitude: number } {
  return office.longitude !== undefined && office.latitude !== undefined;
}

export function getOfficeMapTarget(office: Office, offices: readonly Office[]) {
  const target = office.mapTargetId
    ? offices.find(
        (candidate) => candidate.id === office.mapTargetId && hasOfficeCoordinates(candidate),
      )
    : undefined;
  if (target) return target;
  return hasOfficeCoordinates(office) ? office : undefined;
}

export function isOfficeDirectoryRecord(office: Office) {
  return (
    office.location?.status === 'not_declared' &&
    !office.address &&
    Boolean(office.details?.services?.length)
  );
}

export function isOfficePhysicalSite(office: Office) {
  return (
    office.location?.status === 'declared' ||
    (Boolean(office.address) && office.location?.status !== 'not_declared')
  );
}

const sharedPlaceSourceSections = new Set([
  'Indirizzo della sede principale collegata',
  'Georeferenziazione della sede collegata',
]);

function normalizePlaceAddress(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’‘'`´]/gu, '')
    .replace(/[^\p{L}\p{N}/-]+/gu, ' ')
    .trim()
    .replace(/\s+/gu, ' ');
}

function getDeclaredPlaceIdentity(office: Office) {
  const location = office.location;
  if (location?.status !== 'declared' || !office.address) return undefined;

  const address = normalizePlaceAddress(office.address);
  if (!address || normalizePlaceAddress(location.value) !== address) return undefined;

  try {
    const url = new URL(location.sourceUrl);
    if (!/^https?:$/.test(url.protocol)) return undefined;
    url.pathname = url.pathname.replace(/\/+$/u, '') || '/';
    // Accept only source routes that identify a specific place, not a generic
    // municipality or organization page.
    if (!/\/luoghi\/[^/]+/iu.test(url.pathname) && !/\/schedaLuogo\/\d+\/?$/iu.test(url.pathname))
      return undefined;
    return { page: url.href, address, key: `${url.href}\u0000${address}` };
  } catch {
    return undefined;
  }
}

function isDeclaredSharedPlaceRelation(office: Office) {
  return (
    office.location?.status === 'declared' &&
    sharedPlaceSourceSections.has(office.location.sourceSection ?? '')
  );
}

export function getVisibleOfficeMapTargets(
  visibleOffices: readonly Office[],
  allOffices: readonly Office[],
) {
  const targetIds = new Set(
    visibleOffices.map((office) => getOfficeMapTarget(office, allOffices)?.id).filter(Boolean),
  );
  return allOffices
    .filter(
      (office) => targetIds.has(office.id) && isOfficePhysicalSite(office) && !office.mapTargetId,
    )
    .filter(hasOfficeCoordinates);
}

export function summarizeOfficeMap(
  offices: readonly Office[],
  allOffices: readonly Office[] = offices,
) {
  const physicalSites = offices.filter(isOfficePhysicalSite);
  const pageAddresses = new Map<string, Set<string>>();
  for (const office of allOffices) {
    const identity = getDeclaredPlaceIdentity(office);
    if (!identity) continue;
    const addresses = pageAddresses.get(identity.page) ?? new Set<string>();
    addresses.add(identity.address);
    pageAddresses.set(identity.page, addresses);
  }

  const sharedPlaceKeys = new Set(
    allOffices
      .filter(isDeclaredSharedPlaceRelation)
      .map(getDeclaredPlaceIdentity)
      .filter((identity) => identity && pageAddresses.get(identity.page)?.size === 1)
      .map((identity) => identity!.key),
  );

  const parents = new Map<string, string>();
  const addNode = (node: string) => {
    if (!parents.has(node)) parents.set(node, node);
  };
  const findRoot = (node: string): string => {
    addNode(node);
    const parent = parents.get(node)!;
    if (parent === node) return node;
    const root = findRoot(parent);
    parents.set(node, root);
    return root;
  };
  const union = (left: string, right: string) => {
    const leftRoot = findRoot(left);
    const rightRoot = findRoot(right);
    if (leftRoot !== rightRoot) parents.set(rightRoot, leftRoot);
  };

  for (const office of allOffices) {
    const officeNode = `office:${office.id}`;
    // Preserve the existing mapTargetId grouping, including the canonical
    // marker row when it is available in allOffices.
    union(officeNode, `target:${office.id}`);
    if (office.mapTargetId) union(officeNode, `target:${office.mapTargetId}`);

    const identity = getDeclaredPlaceIdentity(office);
    if (!identity || !sharedPlaceKeys.has(identity.key)) continue;
    union(officeNode, `place:${identity.key}`);
  }

  const canonicalSites = new Set(physicalSites.map((office) => findRoot(`office:${office.id}`)));
  const markerSites = new Set(
    allOffices
      .filter((office) => Boolean(office.mapTargetId) || hasOfficeCoordinates(office))
      .map((office) => findRoot(`office:${office.id}`)),
  );
  const servicesWithoutDeclaredLocation = offices.reduce(
    (count, office) =>
      count +
      (office.details?.services?.filter((service) => service.location?.status === 'not_declared')
        .length ?? 0),
    0,
  );

  return {
    physicalSiteCount: canonicalSites.size,
    markerCount: Array.from(canonicalSites).filter((site) => markerSites.has(site)).length,
    linkedOfficeCount: physicalSites.filter((office) => Boolean(office.mapTargetId)).length,
    directoryRecordCount: offices.filter(isOfficeDirectoryRecord).length,
    servicesWithoutDeclaredLocation,
  };
}

export function officeMapCountsLabel(counts: ReturnType<typeof summarizeOfficeMap>) {
  const labels = [
    `${counts.physicalSiteCount} ${counts.physicalSiteCount === 1 ? 'sede fisica' : 'sedi fisiche'}`,
    `${counts.markerCount} con marker`,
  ];
  if (counts.linkedOfficeCount > 0) {
    labels.push(
      `${counts.linkedOfficeCount} ${counts.linkedOfficeCount === 1 ? 'ufficio collegato' : 'uffici collegati'}`,
    );
  }
  if (counts.servicesWithoutDeclaredLocation > 0) {
    labels.push(
      `${counts.servicesWithoutDeclaredLocation} ${counts.servicesWithoutDeclaredLocation === 1 ? 'servizio' : 'servizi'} senza sede dichiarata`,
    );
  }
  return labels.join(' · ');
}
