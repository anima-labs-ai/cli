import { afterEach, describe, expect, test } from "bun:test";

import { callSignUp } from "../../commands/init/index.js";

const realFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = realFetch;
});

/** Capture the outgoing sign-up request instead of making one. */
function captureSignUpBody(): { read: () => Record<string, unknown> } {
	let captured: Record<string, unknown> = {};
	globalThis.fetch = (async (_url: string, init?: RequestInit) => {
		captured = JSON.parse(String(init?.body ?? "{}"));
		return new Response(
			JSON.stringify({
				agent_id: "agt_1",
				organization_id: "org_1",
				inbox_id: "my-agent@anima.email",
				api_key: "ak_test",
				auth_type: "agent_unverified",
				vault_id: null,
			}),
			{ status: 200, headers: { "content-type": "application/json" } },
		);
	}) as typeof fetch;
	return { read: () => captured };
}

describe("sign-up attribution", () => {
	test("reports the CLI as the acquisition channel", async () => {
		// This is the only signal distinguishing an `am init` sign-up from one
		// that came through the web or a coding agent reading skill.md. Drop it
		// and every CLI sign-up lands in "unknown", which reads as a channel
		// that produced nothing rather than one nobody instrumented.
		const capture = captureSignUpBody();
		await callSignUp("https://api.example", "owner@example.com", "my-agent", false);

		expect(capture.read().source).toBe("cli");
	});

	test("still sends the fields sign-up actually requires", async () => {
		// Guards against a careless edit to the body object dropping a required
		// field while adding the new one — the API would reject every sign-up.
		const capture = captureSignUpBody();
		await callSignUp("https://api.example", "owner@example.com", "my-agent", true);

		expect(capture.read()).toMatchObject({
			human_email: "owner@example.com",
			username: "my-agent",
			provision_vault: true,
			source: "cli",
		});
	});
});
