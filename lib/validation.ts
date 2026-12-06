import { z } from "zod";
import { PARTNERSHIP_TYPES } from "./agreement";

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(2, { error: `Please enter your ${label.toLowerCase()}` })
    .max(max, { error: `${label} must be ${max} characters or fewer` })
    .refine((v) => !/[\u0000-\u001f<>{}]/.test(v), { error: `${label} contains characters that aren't allowed` });

export const detailsSchema = z.object({
  partner_name: text("Full name", 120),
  partner_role: text("Role / title", 120),
  partner_company: text("Company or organisation", 160),
  partner_country: text("Country", 80),
  partner_email: z
    .union([z.literal(""), z.email({ error: "Please enter a valid email, or leave it empty" }).max(200)])
    .optional()
    .transform((v) => (v ? v.trim().toLowerCase() : null)),
  partnership_type: z.enum(PARTNERSHIP_TYPES, { error: "Please choose a partnership type" }),
});

export type DetailsInput = z.input<typeof detailsSchema>;
export type Details = z.output<typeof detailsSchema>;

/** ~700 KB of base64 is far more than a signature needs. */
const MAX_SIGNATURE_CHARS = 700_000;

export const signatureSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("typed"),
    text: z.string().trim().min(2, { error: "Type your name to sign" }).max(120),
  }),
  z.object({
    method: z.literal("drawn"),
    dataUrl: z
      .string()
      .max(MAX_SIGNATURE_CHARS, { error: "Signature image is too large" })
      .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, { error: "Signature must be a PNG image" }),
  }),
]);

export type SignatureInput = z.infer<typeof signatureSchema>;

export const signRequestSchema = z.object({
  submissionId: z.uuid({ error: "Invalid submission" }),
  details: detailsSchema,
  signature: signatureSchema,
  consentRead: z.literal(true, { error: "Please confirm you have read the letter" }),
  consentElectronic: z.literal(true, { error: "Please agree to sign electronically" }),
  turnstileToken: z.string().max(4096).default(""),
  /** Honeypot: real people never fill this hidden field. */
  website: z.string().max(200).optional(),
});

export type SignRequest = z.input<typeof signRequestSchema>;

export type FieldErrors = Partial<Record<keyof DetailsInput, string>>;

export function detailsErrors(input: DetailsInput): FieldErrors {
  const result = detailsSchema.safeParse(input);
  if (result.success) return {};
  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof DetailsInput;
    errors[key] ??= issue.message;
  }
  return errors;
}
