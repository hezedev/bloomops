import { z } from "zod";

import {
  APARTMENT_STATUSES,
  EMPLOYEE_DEPARTMENTS,
} from "@/lib/domain/constants";

const optionalText = (maximum: number) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(maximum).nullable(),
  );

const optionalEmail = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().trim().email("Enter a valid email address.").max(254).nullable(),
);

const optionalDate = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
    .nullable(),
);

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const apartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Apartment number or name is required.")
    .max(80),
  apartment_type: z.string().trim().min(1, "Apartment type is required.").max(80),
  floor: z.string().trim().min(1, "Floor is required.").max(40),
  status: z.enum(APARTMENT_STATUSES),
  notes: optionalText(2000),
});

export const employeeSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required.").max(80),
  last_name: z.string().trim().min(1, "Last name is required.").max(80),
  email: optionalEmail,
  phone: optionalText(40),
  department: z.enum(EMPLOYEE_DEPARTMENTS),
  job_title: z.string().trim().min(1, "Job title is required.").max(120),
  start_date: optionalDate,
  notes: optionalText(2000),
});

export type ApartmentInput = z.infer<typeof apartmentSchema>;
export type EmployeeInput = z.infer<typeof employeeSchema>;

export type FormState = {
  message: string;
  fieldErrors?: Record<string, string[]>;
};

export const INITIAL_FORM_STATE: FormState = { message: "" };
