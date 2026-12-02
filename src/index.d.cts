export type AIPurpose = 'training' | 'search' | 'user-fetch' | 'agent' | 'data-provider' | 'unknown';

export interface Rule {
  type: 'allow' | 'disallow';
  path: string;
  /** 1-based line number in the file. */
  line: number;
}

export interface Group {
  userAgents: string[];
  rules: Rule[];
  crawlDelay?: number;
  line: number;
}

export interface RobotsTxt {
  groups: Group[];
  sitemaps: string[];
  host: string | null;
  other: { key: string; value: string; line: number }[];
}

export interface Issue {
  line: number;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Issue[];
  warnings: Issue[];
  data: RobotsTxt;
}

export interface Explanation {
  allowed: boolean;
  /** The User-agent group that applied, "*", or null when no group applied. */
  userAgent: string | null;
  /** The rule that decided, or null when no rule matched. */
  rule: Rule | null;
  reason: string;
}

export interface AIBot {
  token: string;
  name: string;
  operator: string;
  purpose: AIPurpose;
}

export interface AIReportCounts {
  total: number;
  blocked: number;
  partial: number;
  allowed: number;
}

export interface AIReport extends AIReportCounts {
  byPurpose: Partial<Record<AIPurpose, AIReportCounts>>;
  bots: (AIBot & { status: 'blocked' | 'partial' | 'allowed'; named: boolean; line: number | null })[];
}

export interface GenerateRule {
  userAgent: string | string[];
  allow?: string | string[];
  disallow?: string | string[];
  crawlDelay?: number;
  comment?: string;
}

export interface GenerateOptions {
  rules?: GenerateRule[];
  /** true blocks every AI bot, or pass purposes such as ['training', 'data-provider']. */
  blockAI?: boolean | AIPurpose | AIPurpose[] | string;
  /** AI bot names to leave out of the block, e.g. ['ChatGPT-User']. */
  allowAI?: string[];
  sitemaps?: string | string[];
  comment?: string;
}

export interface FetchOptions {
  timeout?: number;
  fetch?: typeof fetch;
}

export interface FetchResult {
  url: string;
  status: number | null;
  found: boolean;
  text: string;
  /** rules: use the file. all: no file (4xx), crawl everything. none: server error or unreachable, crawl nothing. */
  access: 'rules' | 'all' | 'none';
  note: string;
}

export interface CheckResult extends ValidationResult {
  site: string;
  url: string;
  status: number | null;
  found: boolean;
  access: 'rules' | 'all' | 'none';
  note: string;
  ai: AIReport;
}

/** Robots input: the text of a robots.txt file, or the result of parse(). */
export type Robots = string | RobotsTxt;

export const MAX_SIZE: number;
export const AI_PURPOSES: AIPurpose[];
export const aiBots: AIBot[];

export function parse(text: string): RobotsTxt;
export function validate(text: string): ValidationResult;
export function explain(robots: Robots, userAgent: string, url?: string): Explanation;
export function isAllowed(robots: Robots, userAgent: string, url?: string): boolean;
export function crawlDelay(robots: Robots, userAgent: string): number | null;
export function sitemaps(robots: Robots): string[];
export function aiReport(robots: Robots, options?: { bots?: AIBot[] }): AIReport;
export function generate(options?: GenerateOptions): string;
export function siteOrigin(input: string): string;
export function fetchRobots(site: string, options?: FetchOptions): Promise<FetchResult>;
export function check(site: string, options?: FetchOptions): Promise<CheckResult>;
