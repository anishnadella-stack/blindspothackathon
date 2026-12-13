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
