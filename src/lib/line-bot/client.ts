import { messagingApi } from "@line/bot-sdk";
import { getLineChannelAccessToken } from "@/lib/line-bot/config";

let client: messagingApi.MessagingApiClient | null = null;
let cachedToken: string | null = null;

export function getLineMessagingClient(): messagingApi.MessagingApiClient {
    const token = getLineChannelAccessToken();
    if (!token) {
        throw new Error("LINE_CHANNEL_ACCESS_TOKEN is not configured");
    }

    if (!client || token !== cachedToken) {
        client = new messagingApi.MessagingApiClient({ channelAccessToken: token });
        cachedToken = token;
    }

    return client;
}

export async function replyLineText(replyToken: string, text: string): Promise<void> {
    const lineClient = getLineMessagingClient();
    await lineClient.replyMessage({
        replyToken,
        messages: [{ type: "text", text }],
    });
}

export async function replyLineTextWithQuickActions(
    replyToken: string,
    text: string,
    actions: Array<
        | { type?: "postback"; label: string; data: string; displayText: string }
        | { type: "uri"; label: string; uri: string }
    >
): Promise<void> {
    const lineClient = getLineMessagingClient();
    await lineClient.replyMessage({
        replyToken,
        messages: [
            {
                type: "text",
                text,
                quickReply: {
                    items: actions.slice(0, 13).map((action) => ({
                        type: "action" as const,
                        action:
                            action.type === "uri"
                                ? {
                                      type: "uri" as const,
                                      label: action.label.slice(0, 20),
                                      uri: action.uri,
                                  }
                                : {
                                      type: "postback" as const,
                                      label: action.label.slice(0, 20),
                                      data: action.data.slice(0, 300),
                                      displayText: action.displayText.slice(0, 300),
                                  },
                    })),
                },
            },
        ],
    });
}

export async function pushLineText(to: string, text: string): Promise<void> {
    const lineClient = getLineMessagingClient();
    await lineClient.pushMessage({
        to,
        messages: [{ type: "text", text }],
    });
}

export async function pushLineFlex(
    to: string,
    altText: string,
    contents: messagingApi.FlexContainer
): Promise<void> {
    const lineClient = getLineMessagingClient();
    await lineClient.pushMessage({
        to,
        messages: [{ type: "flex", altText, contents }],
    });
}

/**
 * Fetch a member's LINE display name within a group. Returns null on any failure
 * (token missing, user left the group, API error) so callers can fall back to the
 * student's system name.
 */
export async function getLineGroupMemberDisplayName(
    groupId: string,
    userId: string
): Promise<string | null> {
    try {
        const lineClient = getLineMessagingClient();
        const profile = await lineClient.getGroupMemberProfile(groupId, userId);
        return profile.displayName?.trim() || null;
    } catch {
        return null;
    }
}

/** Fetch a LINE user's profile name so the teacher can identify the linked account. */
export async function getLineUserDisplayName(userId: string): Promise<string | null> {
    try {
        const profile = await getLineMessagingClient().getProfile(userId);
        return profile.displayName?.trim() || null;
    } catch {
        return null;
    }
}

/** Look up the current group name. LINE may deny access after the bot leaves. */
export async function getLineGroupName(groupId: string): Promise<string | null> {
    try {
        const summary = await getLineMessagingClient().getGroupSummary(groupId);
        return summary.groupName?.trim() || null;
    } catch {
        return null;
    }
}
