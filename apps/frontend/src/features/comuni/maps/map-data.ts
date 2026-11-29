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
const officeDetails = z
  .object({
    verifiedOn: z.iso.date().optional(),
    openingHours: z
      .array(
        z.object({
          label: z.string().min(1),
          schedule: z.array(z.string().min(1)).min(1),
          appointmentRequired: z.boolean().optional(),
          bookingUrl: detailsUrl.optional(),
          sourceUrl: detailsUrl,
        }),
      )
      .min(1)
      .optional(),
    contacts: z
      .array(
        z.discriminatedUnion('type', [
          z.object({
            type: z.literal('phone'),
            label: z.string().min(1),
            value: z.string().min(1),
            sourceUrl: detailsUrl,
          }),
          z.object({
            type: z.literal('email'),
            label: z.string().min(1),
            value: z.email(),
            sourceUrl: detailsUrl,
          }),
          z.object({
            type: z.literal('pec'),
            label: z.string().min(1),
            value: z.email(),
            sourceUrl: detailsUrl,
          }),
          z.object({
            type: z.literal('website'),
            label: z.string().min(1),
            value: detailsUrl,
            sourceUrl: detailsUrl,
          }),
        ]),
      )
      .min(1)
      .optional(),
  })
  .refine(
    ({ verifiedOn, openingHours, contacts }) =>
      Boolean(verifiedOn || openingHours?.length || contacts?.length),
    { message: 'I dettagli della sede non possono essere vuoti' },
  );

export const municipalMapSchema = z
  .object({
    istatCode: z.string().regex(/^\d{6}$/),
    boundary: municipalityGeometry,
    districts: z
      .array(z.object({ name: z.string().min(1), geometry: municipalityGeometry }))
      .optional(),
    offices: z.array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        category: z.enum(['municipio', 'anagrafe', 'sede-comunale', 'ufficio']),
        address: z.string().min(1),
        longitude: z.number().min(-180).max(180).optional(),
        latitude: z.number().min(-90).max(90).optional(),
        sourceId: z.string().min(1),
        locationSourceId: z.string().min(1).optional(),
        url: officialUrl.optional(),
        details: officeDetails.optional(),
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
    ({ offices, sources }) =>
      new Set(sources.map(({ id }) => id)).size === sources.length &&
      new Set(offices.map(({ id }) => id)).size === offices.length &&
      sources.some(({ kind }) => kind === 'boundary') &&
      offices.every(
        ({ longitude, latitude }) => (longitude === undefined) === (latitude === undefined),
      ) &&
      offices.every(({ sourceId }) =>
        sources.some(({ id, kind }) => id === sourceId && kind === 'offices'),
      ) &&
      offices.every(
        ({ sourceId, locationSourceId }) =>
          !locationSourceId ||
          (locationSourceId !== sourceId &&
            sources.some(({ id, kind }) => id === locationSourceId && kind === 'offices')),
      ),
  );

export type MunicipalMapData = z.infer<typeof municipalMapSchema>;
export type Office = MunicipalMapData['offices'][number];
export type OfficeCategory = Office['category'];

export const officeCategoryLabels: Record<OfficeCategory, string> = {
  municipio: 'Municipio',
  anagrafe: 'Anagrafe',
  'sede-comunale': 'Sede comunale',
  ufficio: 'Ufficio',
};

export function hasOfficeCoordinates(
  office: Office,
): office is Office & { longitude: number; latitude: number } {
  return office.longitude !== undefined && office.latitude !== undefined;
}
