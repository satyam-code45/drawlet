import { z } from "zod";

// trimmed and lowercased, so Foo@x.com and foo@x.com are one account
export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: "Enter a valid email address." }).max(254, { message: "That email is too long." }));

// bcrypt only reads the first 72 bytes, so anything longer would be silently cut
export const PasswordSchema = z
  .string()
  .min(8, { message: "Use at least 8 characters." })
  .refine((p) => p.trim().length > 0, { message: "A password can't be only spaces." })
  .refine((p) => new TextEncoder().encode(p).length <= 72, { message: "Use at most 72 characters." })
  .refine((p) => /\p{Lu}/u.test(p), { message: "Add an uppercase letter." })
  .refine((p) => /\p{Ll}/u.test(p), { message: "Add a lowercase letter." })
  .refine((p) => /\p{Nd}/u.test(p), { message: "Add a number." })
  .refine((p) => /[^\p{L}\p{Nd}\s]/u.test(p), { message: "Add a symbol, like ! or #." });

// sign-up only asks who you are; the password is chosen from the emailed link
export const SignUpSchema = z.object({
  email: EmailSchema,
  name: z
    .string()
    .trim()
    .min(1, { message: "Name is required." })
    .max(100, { message: "Name is too long." }),
});

// no minimum here, older accounts may have shorter passwords
export const SignInSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(200),
});

export const CreateRoomSchema = z.object({
  name: z
    .string()
    .min(1, { message: "Room name is required." })
    .max(50, { message: "Room name cannot exceed 50 characters." }),
  password: z.string().max(72, { message: "Room password cannot exceed 72 characters." }).optional(),
});
