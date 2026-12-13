/**
 * Family-tools registry: the integration point for Person 2's features
 * (letters, Response Checker, follow-up tracking, evidence packet).
 *
 * Person 2 registers a tool from src/family/<their-folder>/index.ts and adds one import
 * line to src/family/tools.ts. The core app renders registered tools under the
 * "Family tools" tab of a case, passing the active case and its analysis.
 */
import type { ComponentType } from 'react';
import type { CaseAnalysis, LeadCase } from '../domain/types';

export interface FamilyToolProps {
  leadCase: LeadCase;
  analysis: CaseAnalysis;
}

export interface FamilyToolRegistration {
  id: string;
  title: string;
  description: string;
  Component: ComponentType<FamilyToolProps>;
}

const tools: FamilyToolRegistration[] = [];

export function registerFamilyTool(tool: FamilyToolRegistration): void {
  if (tools.some((t) => t.id === tool.id)) return;
  tools.push(tool);
}

export function getFamilyTools(): FamilyToolRegistration[] {
  return [...tools];
}

/**
 * Cross-tab navigation into a family tool, e.g. Overview's "Draft this letter" button.
 * The payload is read once by the tool that was opened.
 */
let pending: { toolId: string; payload: string | null } | null = null;

export function openFamilyTool(toolId: string, payload: string | null = null): void {
  pending = { toolId, payload };
  if (typeof window === 'undefined') return;
  window.location.hash = `#/case/${toolId}`;
  // If the Letters & replies tab is already open, tell it to switch tools.
  window.dispatchEvent(new CustomEvent('leadduty:open-tool', { detail: toolId }));
}

/** Which tool the Letters & replies tab should show first (does not clear the payload). */
export function peekPendingTool(): string | null {
  return pending?.toolId ?? null;
}

export function takePendingPayload(toolId: string): string | null {
  if (!pending || pending.toolId !== toolId) return null;
  const p = pending.payload;
  pending = null;
  return p;
}
