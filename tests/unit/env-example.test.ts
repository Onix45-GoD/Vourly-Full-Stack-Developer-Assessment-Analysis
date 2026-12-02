import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const envExample = readFileSync(join(process.cwd(), ".env.example"), "utf8");

function valueOf(name: string): string | undefined {
  const line = envExample
    .split(/\r?\n/)
    .find((entry) => entry.startsWith(`${name}=`));
  return line?.slice(name.length + 1);
}

describe(".env.example", () => {
  it("lists the variables the application needs", () => {
    expect(valueOf("SUPABASE_URL")).toBeDefined();
    expect(valueOf("SUPABASE_PUBLISHABLE_KEY")).toBeDefined();
  });

  it("contains placeholders, not real Supabase keys", () => {
    expect(valueOf("SUPABASE_URL")).toBe("https://your-project-ref.supabase.co");
    expect(envExample).not.toMatch(/sb_(publishable|secret)_/);
    expect(envExample).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/); // JWT-style legacy keys
  });

  it("does not ask for a secret or service-role key", () => {
    expect(envExample).not.toMatch(/SECRET_KEY|SERVICE_ROLE/i);
  });
});
