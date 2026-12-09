import { loginSchema, newCaseSchema, newClientSchema } from '@/schemas';

describe('Zod Validation Schemas', () => {
  describe('loginSchema', () => {
    it('accepts valid email and password', () => {
      const valid = { email: 'counsel@firm.com', password: 'securePassword123' };
      const result = loginSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('rejects invalid email', () => {
      const invalid = { email: 'not-an-email', password: 'password123' };
      const result = loginSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('rejects short passwords', () => {
      const invalid = { email: 'counsel@firm.com', password: '123' };
      const result = loginSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });
  });

  describe('newCaseSchema', () => {
    it('validates a complete new case input', () => {
      const valid = {
        caseTitle: 'Estate vs. Global Corp',
        caseNumber: '#CV-2023-8942',
        caseType: 'Civil Litigation',
        court: 'Superior Court, Div 4',
        judge: 'Hon. Maria G.',
        hearing: 'Oct 24, 2023',
      };
      const result = newCaseSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('requires essential case fields', () => {
      const incomplete = { caseTitle: 'AB' };
      const result = newCaseSchema.safeParse(incomplete);
      expect(result.success).toBe(false);
    });
  });

  describe('newClientSchema', () => {
    it('validates new client input with required fields', () => {
      const valid = {
        firstName: 'Jonathan',
        lastName: 'Sterling',
        email: 'j.sterling@outlook.com',
        phone: '+1 (555) 019-2847',
        clientType: 'corporate',
        status: 'active',
      };
      const result = newClientSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });
  });
});
