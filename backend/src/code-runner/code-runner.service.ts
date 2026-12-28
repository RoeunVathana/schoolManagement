import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CodeRunnerLanguage } from './dto/run-code.dto';

type RunnerStage = {
  stdout?: string | null;
  stderr?: string | null;
  output?: string | null;
  code?: number | null;
  signal?: string | null;
  status?: string | null;
  message?: string | null;
};

type Runtime = {
  language: string;
  file: string;
  judge0Id: number;
};

type Judge0Result = {
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  status?: { id?: number; description?: string } | null;
};

const DEFAULT_JUDGE0_URL = 'https://ce.judge0.com';
const DEFAULT_ONLINE_COMPILER_GUEST_URL = 'https://api.onlinecompiler.io/api/guest/run-code/';

const onlineCompilerByLanguage: Record<CodeRunnerLanguage, string> = {
  c: 'gcc-15',
  cpp: 'g++-15-cpp23',
  csharp: 'dotnet-csharp-10',
  dart: 'dart-3.13',
  go: 'go-1.26',
  java: 'openjdk-25',
  javascript: 'nodejs-24',
  kotlin: 'kotlin-2.4',
  laravel: 'php-8.5',
  node: 'nodejs-24',
  php: 'php-8.5',
  python: 'python-3.14',
  rust: 'rust-1.93',
  shell: 'bash-5.2',
  sql: 'sqlite-3',
  swift: 'swift-6.4',
};

// Judge0 language IDs are stable runtime identifiers exposed by its public
// CE instance. CODE_RUNNER_URL can still point to a private Judge0 or Piston
// deployment without changing the frontend contract.
const runtimeByLanguage: Record<CodeRunnerLanguage, Runtime> = {
  c: { language: 'c', file: 'main.c', judge0Id: 103 },
  cpp: { language: 'c++', file: 'main.cpp', judge0Id: 105 },
  csharp: { language: 'csharp', file: 'Program.cs', judge0Id: 51 },
  dart: { language: 'dart', file: 'main.dart', judge0Id: 90 },
  go: { language: 'go', file: 'main.go', judge0Id: 106 },
  java: { language: 'java', file: 'Main.java', judge0Id: 91 },
  javascript: { language: 'javascript', file: 'main.js', judge0Id: 102 },
  kotlin: { language: 'kotlin', file: 'Main.kt', judge0Id: 111 },
  laravel: { language: 'php', file: 'main.php', judge0Id: 98 },
  node: { language: 'javascript', file: 'main.js', judge0Id: 102 },
  php: { language: 'php', file: 'main.php', judge0Id: 98 },
  python: { language: 'python', file: 'main.py', judge0Id: 109 },
  rust: { language: 'rust', file: 'main.rs', judge0Id: 108 },
  shell: { language: 'bash', file: 'main.sh', judge0Id: 46 },
  sql: { language: 'sqlite3', file: 'main.sql', judge0Id: 82 },
  swift: { language: 'swift', file: 'main.swift', judge0Id: 83 },
};

const clampOutput = (value: unknown, max = 8000) => String(value ?? '').slice(0, max);

const JAVA_PUBLIC_TYPE_PATTERN = /\bpublic\s+(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/;

function getJavaPublicTypeName(code: string): string | null {
  return code.match(JAVA_PUBLIC_TYPE_PATTERN)?.[1] || null;
}

function normalizeJavaForJudge0(code: string): string {
  const publicTypeName = getJavaPublicTypeName(code);
  if (!publicTypeName || publicTypeName === 'Main') return code;

  // Judge0 compiles the submitted source as Main.java. Rename the public type
  // and its references so examples such as `public class HelloWorld` compile
  // without asking learners to change a perfectly valid Java class name.
  const identifier = new RegExp(`\\b${publicTypeName.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}\\b`, 'g');
  return code.replace(identifier, 'Main');
}

function getPistonFileName(runtime: Runtime, code: string): string {
  if (runtime.language !== 'java') return runtime.file;
  const publicTypeName = getJavaPublicTypeName(code);
  return publicTypeName ? `${publicTypeName}.java` : runtime.file;
}

@Injectable()
export class CodeRunnerService {
  constructor(private readonly config: ConfigService) {}

  private settings() {
    const rawUrl = this.config.get<string>('CODE_RUNNER_URL')?.trim().replace(/\/$/, '');
    const requestedProvider = this.config.get<string>('CODE_RUNNER_PROVIDER')?.trim().toLowerCase();

    // An explicit provider keeps private deployments predictable. With no
    // URL, use the HTTPS Judge0 CE sandbox so production works immediately.
    if (requestedProvider === 'piston') {
      return { provider: 'piston', baseUrl: rawUrl || '' } as const;
    }

    if (requestedProvider === 'judge0' || !rawUrl || /^your[-_]/i.test(rawUrl)) {
      return { provider: 'judge0', baseUrl: rawUrl || DEFAULT_JUDGE0_URL } as const;
    }

    // Existing installations used CODE_RUNNER_URL for Piston. Preserve that
    // contract when a real URL is supplied without a provider flag.
    return { provider: 'piston', baseUrl: rawUrl } as const;
  }

  private endpoint() {
    const { provider, baseUrl } = this.settings();
    if (!baseUrl) return '';
    if (provider === 'judge0') return `${baseUrl}/submissions?base64_encoded=false&wait=true`;
    return baseUrl.endsWith('/execute') ? baseUrl : `${baseUrl}/api/v2/execute`;
  }

  configuration() {
    const { provider, baseUrl } = this.settings();
    const endpoint = this.endpoint();
    if (!endpoint) return { configured: false, provider: null };

    try {
      const url = new URL(endpoint);
      if (String(this.config.get<string>('NODE_ENV')).toLowerCase() === 'production' && url.protocol !== 'https:') {
        return { configured: false, provider: null };
      }
      // Do not disclose the configured runner hostname to unauthenticated
      // clients; the frontend only needs to know whether execution is ready.
      return { configured: true, provider };
    } catch {
      return { configured: false, provider: null };
    }
  }

  async execute(language: CodeRunnerLanguage, code: string, stdin = '') {
    const endpoint = this.endpoint();
    if (!endpoint) {
      throw new ServiceUnavailableException('Code runner is not configured. Set CODE_RUNNER_URL on the API service.');
    }

    const runtime = runtimeByLanguage[language];
    if (!runtime) throw new BadRequestException('This language is not available in the secure runner.');

    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    const token = this.config.get<string>('CODE_RUNNER_API_KEY')?.trim();
    if (token) {
      headers['X-Auth-Token'] = token;
      headers.Authorization = `Bearer ${token}`;
    }

    const { provider } = this.settings();
    if (provider === 'judge0') {
      try {
        return await this.executeJudge0(endpoint, runtime, code, stdin, headers);
      } catch (error) {
        // Judge0 CE can temporarily reject its public submission queue. Keep
        // the lab usable by falling back to another isolated runner instead of
        // exposing a generic "rejected the request" error to learners.
        try {
          return await this.executeOnlineCompiler(language, code, stdin);
        } catch {
          throw error;
        }
      }
    }

    return this.executePiston(endpoint, runtime, code, stdin, headers);
  }

  private async executeOnlineCompiler(language: CodeRunnerLanguage, code: string, stdin: string) {
    const configuredKey = this.config.get<string>('ONLINECOMPILER_API_KEY')?.trim() || this.config.get<string>('CODE_RUNNER_FALLBACK_API_KEY')?.trim();
    const configuredBaseUrl = this.config.get<string>('ONLINECOMPILER_URL')?.trim().replace(/\/$/, '');
    const endpoint = configuredBaseUrl
      ? `${configuredBaseUrl}${configuredBaseUrl.endsWith('/run-code-sync') ? '/' : '/run-code-sync/'}`
      : (configuredKey ? 'https://api.onlinecompiler.io/api/run-code-sync/' : DEFAULT_ONLINE_COMPILER_GUEST_URL);
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (configuredKey) headers.Authorization = configuredKey;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ compiler: onlineCompilerByLanguage[language], code, input: stdin }),
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('The fallback code runner is unavailable. Please try again shortly.');
    }

    const payload = await response.json().catch(() => ({})) as { output?: string; error?: string; status?: string; exit_code?: number; signal?: string | null; message?: string };
    if (!response.ok) throw new ServiceUnavailableException(clampOutput(payload?.message || payload?.error, 500) || 'The fallback code runner rejected the request.');

    return {
      language: onlineCompilerByLanguage[language],
      compile: null,
      run: this.stage({
        stdout: payload.output,
        stderr: payload.error,
        code: payload.exit_code ?? null,
        signal: payload.signal,
        status: payload.status,
        message: payload.status && payload.status !== 'success' ? payload.error || payload.status : null,
      }),
    };
  }

  private async executePiston(endpoint: string, runtime: Runtime, code: string, stdin: string, headers: Record<string, string>) {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language: runtime.language,
          version: '*',
          files: [{ name: getPistonFileName(runtime, code), content: code }],
          stdin,
          compile_timeout: 10000,
          run_timeout: 3000,
          compile_cpu_time: 10000,
          run_cpu_time: 3000,
          compile_memory_limit: 128 * 1024 * 1024,
          run_memory_limit: 128 * 1024 * 1024,
        }),
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('The secure code runner is unavailable. Please try again shortly.');
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ServiceUnavailableException(clampOutput(payload?.message, 500) || 'The secure code runner rejected the request.');
    }

    const compile = payload?.compile as RunnerStage | undefined;
    const run = payload?.run as RunnerStage | undefined;
    return {
      language: runtime.language,
      compile: compile ? this.stage(compile) : null,
      run: run ? this.stage(run) : null,
    };
  }

  private async executeJudge0(endpoint: string, runtime: Runtime, code: string, stdin: string, headers: Record<string, string>) {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ language_id: runtime.judge0Id, source_code: normalizeJavaForJudge0(code), stdin }),
        signal: AbortSignal.timeout(25000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('The secure code runner is unavailable. Please try again shortly.');
    }

    const payload = await response.json().catch(() => ({})) as Judge0Result & { error?: string };
    if (!response.ok) {
      throw new ServiceUnavailableException(clampOutput(payload?.error || payload?.message, 500) || 'The secure code runner rejected the request.');
    }
    if (payload.error) {
      throw new ServiceUnavailableException(clampOutput(payload.error, 500));
    }

    const statusId = Number(payload.status?.id || 0);
    const status = payload.status?.description || null;
    const compileOutput = clampOutput(payload.compile_output);
    const hasCompilationError = statusId === 6 || /compilation\s+error/i.test(status || '');
    const compile = hasCompilationError
      ? this.stage({
          stderr: compileOutput || payload.message || status,
          code: 1,
          status,
          message: payload.message || status,
        })
      : null;
    const run = compile
      ? null
      : this.stage({
          stdout: payload.stdout,
          // Some runtimes (notably Dart and Kotlin) put harmless compiler
          // warnings in compile_output even when the program is accepted.
          // Keep that context visible without turning a successful run into
          // a false compilation error.
          stderr: [compileOutput, payload.stderr].filter(Boolean).join('\n'),
          code: statusId === 3 ? 0 : statusId ? 1 : null,
          status,
          message: payload.message || (statusId && statusId !== 3 ? status : null),
        });

    return {
      language: runtime.language,
      compile,
      run,
    };
  }

  private stage(stage: RunnerStage) {
    return {
      stdout: clampOutput(stage.stdout || stage.output),
      stderr: clampOutput(stage.stderr),
      code: stage.code ?? null,
      signal: stage.signal ?? null,
      status: stage.status ?? null,
      message: clampOutput(stage.message, 500) || null,
    };
  }
}
