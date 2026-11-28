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
        category: z.enum(['municipio', 'anagrafe']),
        address: z.string().min(1),
        longitude: z.number().min(-180).max(180),
        latitude: z.number().min(-90).max(90),
        sourceId: z.string().min(1),
        url: officialUrl.optional(),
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
      offices.every(({ sourceId }) =>
        sources.some(({ id, kind }) => id === sourceId && kind === 'offices'),
      ),
  );

export type MunicipalMapData = z.infer<typeof municipalMapSchema>;
export type Office = MunicipalMapData['offices'][number];
export type OfficeCategory = Office['category'];
