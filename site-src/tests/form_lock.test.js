import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateFields, GOAL_REQUIRED_FIELDS, isFieldRequired } from '../src/components/submission/submissionLogic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteSrcRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(siteSrcRoot, '..');

const LOCKED_FORM_FILES = [
  'site-src/src/components/forms/GuidedFormPrimitives.jsx',
  'site-src/src/components/submission/submissionLogic.js',
  'site-src/src/components/submission/ListingSubmissionForm.jsx',
  'site-src/src/components/submission/SchedulePicker.jsx',
  'site-src/src/components/submission/DuplicateWarningModal.jsx',
  'site-src/src/components/AgreementCheckboxes.jsx',
  'site-src/src/components/ClaimBusinessModal.jsx',
  'site-src/src/components/SomethingChangedModal.jsx',
  'site-src/src/components/BugReportModal.jsx',
  'site-src/src/components/ImageUpload.jsx',
  'site-src/src/pages/Contact.jsx',
  'site-src/src/pages/ClaimBenefits.jsx',
  'site-src/src/pages/NewsletterSubscribe.jsx',
  'website/shared/unified-form.js',
  'website/hamper/apply.html',
];

describe('Header, Footer & Form Lock Protection', () => {
  it('enforces LOCKED FORM markers on every form file', () => {
    for (const rel of LOCKED_FORM_FILES) {
      const fullPath = path.join(repoRoot, rel);
      const src = fs.readFileSync(fullPath, 'utf8');
      expect(src, `${rel} must carry LOCKED FORM protection marker`).toContain('LOCKED FORM');
      expect(src, `${rel} must require explicit user permission`).toContain('explicit user permission');
    }
  });

  it('keeps Navbar.jsx locked and guardrails.md enforcing explicit permission for Header, Footer, and Forms', () => {
    const navbar = fs.readFileSync(path.join(siteSrcRoot, 'src/components/Navbar.jsx'), 'utf8');
    expect(navbar).toContain('LOCKED:');

    const guardrails = fs.readFileSync(path.join(repoRoot, '.agents/rules/guardrails.md'), 'utf8');
    expect(guardrails).toContain('Header');
    expect(guardrails).toContain('Footer');
    expect(guardrails).toContain('ALL Forms');
    expect(guardrails).toContain('explicit permission before making any future edits to the Header, Footer, or any Form');
  });

  it('enforces zero required-field restrictions for Admin while preserving minimal public required fields', () => {
    for (const kind of ['event', 'dining', 'sale', 'business']) {
      expect(validateFields(kind, {}, { isAdmin: true })).toBeNull();
      expect(isFieldRequired(kind, 'title', true)).toBe(false);
      expect(isFieldRequired(kind, 'phone', true)).toBe(false);
      expect(GOAL_REQUIRED_FIELDS[kind]).toBeInstanceOf(Set);
      expect(GOAL_REQUIRED_FIELDS[kind].size).toBeGreaterThan(0);
    }

    // Public forms enforce required fields (including Contact Phone)
    expect(validateFields('event', {}, { isAdmin: false })).toBeTruthy();
    expect(isFieldRequired('event', 'phone', false)).toBe(true);
    expect(isFieldRequired('business', 'phone', false)).toBe(true);
  });

  it('keeps NewsletterSubscribe.jsx as the standalone single-use form exception', () => {
    const src = fs.readFileSync(path.join(siteSrcRoot, 'src/pages/NewsletterSubscribe.jsx'), 'utf8');
    expect(src).toContain('Single-Use Newsletter Exception');
    expect(src).not.toContain('ListingSubmissionForm');
  });
});
