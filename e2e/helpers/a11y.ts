import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * Runs the accessibility audit against WCAG 2.1 A/AA and axe's best-practice
 * rules. Nothing is disabled: a violation fails the page it was found on, and
 * the message names the rule so the fix is actionable without opening a report.
 */
export async function expectNoAxeViolations(page: Page, screen: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze();

  const summary = results.violations.map((violation) => {
    const nodes = violation.nodes
      .slice(0, 3)
      .map((node) => node.target.join(' '))
      .join(', ');
    return `${violation.id} [${violation.impact ?? 'unknown'}] on ${nodes}`;
  });

  expect(summary, `${screen}: axe violations`).toEqual([]);
}
