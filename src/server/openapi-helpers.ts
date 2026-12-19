import { z } from "zod";

/** مخطط JSON لطلب من مخطط zod نفسه المستخدم في التحقق، فلا يختلف التوثيق عن الكود */
export const body = (schema: z.ZodType, example?: unknown) => ({
  required: true,
  content: { "application/json": { schema: z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }), example } },
});

export const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
export const ok = (schema: object, description = "OK") => ({
  description,
  content: { "application/json": { schema: { type: "object", properties: { data: schema } } } },
});
export const list = (item: string) => ({
  description: "OK",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: {
          data: { type: "array", items: ref(item) },
          nextCursor: { type: ["string", "null"], description: "Pass as `cursor` to get the next page" },
        },
      },
    },
  },
});
export const errors = (...codes: number[]) =>
  Object.fromEntries(codes.map((c) => [String(c), { $ref: `#/components/responses/E${c}` }]));
export const perm = (...p: string[]) => ({
  "x-permissions": p,
  description: `**Required permission:** \`${p.join("` or `")}\``,
});
export const pathId = (description: string) => ({
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string" },
  description,
});
export const page = [
  { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } },
  { name: "cursor", in: "query", schema: { type: "string" } },
];

export const money = { type: "number", example: 2466.46 };
export const weight = { type: "number", example: 5.25 };
