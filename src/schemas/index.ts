import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  firmName: z.string().min(2, 'Firm or Chambers name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export type RegisterFormData = z.infer<typeof registerSchema>;

export const newCaseSchema = z.object({
  caseTitle: z.string().min(3, 'Case title is required (min 3 chars)'),
  caseNumber: z.string().min(3, 'Case number is required'),
  caseType: z.string().min(1, 'Please select a case type'),
  court: z.string().min(2, 'Court name is required'),
  judge: z.string().min(2, 'Judge name is required'),
  hearing: z.string().min(1, 'Next hearing date is required'),
  petitioner: z.string().optional(),
  respondent: z.string().optional(),
  courtHall: z.string().optional(),
  stage: z.string().optional(),
  priority: z.enum(['Regular', 'High', 'Urgent']).default('Regular'),
});

export type NewCaseFormData = z.infer<typeof newCaseSchema>;

export const newClientSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().min(7, 'Phone number is required'),
  clientType: z.enum(['individual', 'corporate', 'government']),
  status: z.enum(['active', 'lead', 'inactive']).default('lead'),
});

export type NewClientFormData = z.infer<typeof newClientSchema>;

export const newEventSchema = z.object({
  title: z.string().min(2, 'Title is required'),
  date: z.string().min(4, 'Date is required'),
  time: z.string().min(2, 'Time is required'),
  type: z.enum(['hearing', 'meeting', 'deadline']),
  relatedCaseId: z.string().optional(),
  notes: z.string().optional(),
});

export type NewEventFormData = z.infer<typeof newEventSchema>;

export const profileSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().min(5, 'Phone number is required'),
  role: z.enum(['partner', 'associate', 'paralegal']),
  firm: z.string().min(1, 'Firm name is required'),
});

export type ProfileFormData = z.infer<typeof profileSchema>;
