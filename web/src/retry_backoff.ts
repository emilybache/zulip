import * as z from "zod/mini";

const rate_limited_error_schema = z.object({
    "retry-after": z.number(),
    code: z.literal("RATE_LIMIT_HIT"),
});

function get_exponential_backoff_scale(
    attempts: number,
    faster_backoff: boolean,
    slower_backoff: boolean,
): number {
    if (slower_backoff) {
        // Starts at 2-4s and reaches the 45-90s cap by retry 4;
        // 5 retries span ~3 minutes total.
        return Math.min(4 ** attempts, 90);
    }
    if (faster_backoff) {
        // Starts at 1-2s and ends at 16-32s after enough failures.
        return Math.min(2 ** attempts, 32);
    }
    // Starts at 1-2s and ends at 45-90s after enough failures.
    return Math.min(2 ** ((attempts + 1) / 2), 90);
}

function get_rate_limit_delay_secs(xhr: JQuery.jqXHR<unknown> | undefined): number {
    if (xhr?.status !== 429) {
        return 0;
    }
    const parsed = rate_limited_error_schema.safeParse(xhr.responseJSON);
    if (!parsed.success) {
        return 0;
    }
    // Add a bit of jitter to the required delay suggested by the
    // server, because we may be racing with other copies of the web
    // app.
    return parsed.data["retry-after"] + Math.random() * 0.5;
}

export let get_retry_backoff_seconds = (
    xhr: JQuery.jqXHR<unknown> | undefined,
    attempts: number,
    faster_backoff = false,
    slower_backoff = false,
): number => {
    // We need to respect the server's rate-limiting headers, but beyond
    // that, we also want to avoid contributing to a thundering herd if
    // the server is giving us 500/502 responses.
    //
    // We do the maximum of the retry-after header and an exponential
    // backoff.
    const backoff_scale = get_exponential_backoff_scale(attempts, faster_backoff, slower_backoff);
    // Add a bit jitter to backoff scale.
    const backoff_delay_secs = ((1 + Math.random()) / 2) * backoff_scale;
    return Math.max(backoff_delay_secs, get_rate_limit_delay_secs(xhr));
};

export function rewire_get_retry_backoff_seconds(value: typeof get_retry_backoff_seconds): void {
    get_retry_backoff_seconds = value;
}
