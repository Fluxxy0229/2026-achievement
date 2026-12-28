import { createHash } from "node:crypto";
import { del, list, put } from "@vercel/blob";

const PREFIX = "cakes/";
const NAME_PATTERN = /^[\p{L}\p{N}_. -]{2,24}$/u;
const STYLE_IDS = new Set(["classic", "sprinkles", "berries", "layered", "stars", "flowers", "hearts"]);
const COLOR_IDS = new Set(["rose", "lavender", "peach", "mint", "vanilla", "blueberry"]);

function reply(response, status, payload) {
    response.setHeader("Cache-Control", "no-store");
    response.status(status).json(payload);
}

function normalizedNickname(value) {
    return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function nicknamePath(nickname) {
    const key = nickname.toLocaleLowerCase();
    const digest = createHash("sha256").update(key).digest("hex");
    return `${PREFIX}${digest}.json`;
}

function isValidCake(cake) {
    if (!cake || typeof cake !== "object" || Array.isArray(cake)) return false;
    const validColor = COLOR_IDS.has(cake.color) || (typeof cake.color === "string" && /^#[\da-f]{6}$/i.test(cake.color));
    return validColor && STYLE_IDS.has(cake.style) && Array.isArray(cake.achievements) && cake.achievements.length <= 100 && cake.achievements.every(item => typeof item === "string" && item.trim().length > 0 && item.length <= 150);
}

async function listAllBlobs() {
    const blobs = [];
    let cursor;
    let hasMore = true;
    while (hasMore) {
        const page = await list({ prefix: PREFIX, limit: 1000, cursor, storeId: process.env.ACHIEVEMENT_2026_STORE_ID });
        blobs.push(...page.blobs);
        cursor = page.cursor;
        hasMore = page.hasMore;
    }
    return blobs;
}

async function readBlobJson(blob) {
    try {
        const result = await fetch(blob.url, { cache: "no-store" });
        if (!result.ok) return null;
        const value = await result.json();
        if (!value || typeof value.nickname !== "string" || !isValidCake(value.cake)) return null;
        return {
            nickname: value.nickname,
            cake: value.cake,
            likes: Array.isArray(value.likes) ? value.likes.filter(item => typeof item === "string").slice(0, 10000) : []
        };
    } catch {
        return null;
    }
}

async function handleGet(response) {
    const blobs = await listAllBlobs();
    const users = {};
    for (let index = 0; index < blobs.length; index += 25) {
        const batch = await Promise.all(blobs.slice(index, index + 25).map(readBlobJson));
        batch.filter(Boolean).forEach(user => {
            users[user.nickname] = { cake: user.cake, likes: user.likes };
        });
    }
    reply(response, 200, { users });
}

async function handlePost(request, response) {
    let body = request.body;
    if (typeof body === "string") {
        try {
            body = JSON.parse(body);
        } catch {
            return reply(response, 400, { error: "Invalid JSON body." });
        }
    }
    const nickname = normalizedNickname(body?.nickname);
    if (!NAME_PATTERN.test(nickname)) return reply(response, 400, { error: "Nickname must be 2 to 24 supported characters." });
    if (!isValidCake(body?.cake)) return reply(response, 400, { error: "Cake data is invalid." });
    const likes = Array.isArray(body.likes) ? [...new Set(body.likes.filter(item => typeof item === "string").map(normalizedNickname).filter(item => NAME_PATTERN.test(item)))].slice(0, 10000) : [];
    const record = { nickname, cake: body.cake, likes };
    await put(nicknamePath(nickname), JSON.stringify(record), {
        access: "public",
        contentType: "application/json; charset=utf-8",
        cacheControlMaxAge: 60,
        allowOverwrite: true,
        storeId: process.env.ACHIEVEMENT_2026_STORE_ID
    });
    reply(response, 200, { user: { cake: record.cake, likes: record.likes } });
}

async function handleDelete(request, response) {
    let body = request.body;
    if (typeof body === "string") {
        try {
            body = JSON.parse(body);
        } catch {
            return reply(response, 400, { error: "Invalid JSON body." });
        }
    }
    const nickname = normalizedNickname(body?.nickname);
    if (!NAME_PATTERN.test(nickname)) return reply(response, 400, { error: "Nickname must be 2 to 24 supported characters." });
    await del(nicknamePath(nickname), { storeId: process.env.ACHIEVEMENT_2026_STORE_ID });
    reply(response, 200, { deleted: true });
}

export default async function handler(request, response) {
    if (!process.env.ACHIEVEMENT_2026_STORE_ID) return reply(response, 500, { error: "The connected Blob store ID is missing from this environment." });
    try {
        if (request.method === "GET") return await handleGet(response);
        if (request.method === "POST") return await handlePost(request, response);
        if (request.method === "DELETE") return await handleDelete(request, response);
        response.setHeader("Allow", "GET, POST, DELETE");
        return reply(response, 405, { error: "Method not allowed." });
    } catch {
        return reply(response, 500, { error: "The cake storage service could not complete the request." });
    }
}
