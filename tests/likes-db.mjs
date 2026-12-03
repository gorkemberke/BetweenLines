// Run with PGLITE_MODULE pointing to the installed @electric-sql/pglite entry.
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
const {PGlite} = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const db = new PGlite();
const run = sql => db.exec(sql);
const rows = async (query, values=[]) => (await db.query(query, values)).rows;
const ids = {
  author:"00000000-0000-0000-0000-000000000001",
  first:"00000000-0000-0000-0000-000000000002",
  second:"00000000-0000-0000-0000-000000000003",
  post:"00000000-0000-0000-0000-000000000004",
};
const login = async (user, role="authenticated") => {
  await run(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ""}', false); set role ${role};`);
};
const like = () => db.query("insert into public.community_post_likes(post_id) values ($1)", [ids.post]);
const count = async () => (await rows("select like_count from public.community_posts where id=$1", [ids.post]))[0]?.like_count;

await run(`
  create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
`);
const migrationDir = new URL("../supabase/migrations/", import.meta.url);
for (const file of (await readdir(migrationDir)).filter(f => f.endsWith(".sql")).sort()) {
  await run(await readFile(new URL(file, migrationDir), "utf8"));
}
for (const name of ["author","first","second"]) {
  await db.query("insert into auth.users(id) values ($1)", [ids[name]]);
  await db.query("insert into public.profiles(id,username) values ($1,$2)", [ids[name],name]);
}
await db.query("insert into public.community_posts(id,owner_id,username,book,author,quote,note) values ($1,$2,'author','Test','Yazar','Alıntı','Not')", [ids.post,ids.author]);

const reply = (name) => db.query(
  "insert into public.community_replies(post_id,owner_id,username,body) values ($1,$2,$3,'Yanıt')",
  [ids.post,ids[name],name]);
const replies = () => rows("select reply_count from public.community_reply_counts(array[$1::uuid])",[ids.post]);
await login(ids.author);
assert.deepEqual((await replies()).map(row => Number(row.reply_count)), [0]);
await reply("author");
await login(ids.first);
await reply("first");
await run("reset role");
const firstPublic = (await rows("select public_id from public.profiles where id=$1", [ids.first]))[0].public_id;
await login(ids.second);
await db.query("insert into public.reader_blocks(blocker_id,reader_id) values ($1,$2)", [ids.second,firstPublic]);
assert.deepEqual((await replies()).map(row => Number(row.reply_count)), [1]);
await db.query("delete from public.reader_blocks where blocker_id=$1 and reader_id=$2", [ids.second,firstPublic]);
await login(null, "anon");
assert.deepEqual((await replies()).map(row => Number(row.reply_count)), [2]);
assert.equal(await count(), 0);
await assert.rejects(like, {code:"42501"});
await assert.rejects(rows("select * from public.community_post_likes"), {code:"42501"});

await login(ids.first);
await like();
await assert.rejects(like, {code:"23505"});
assert.equal(await count(), 1);
await assert.rejects(db.query("insert into public.community_post_likes(post_id,user_id) values ($1,$2)", [ids.post,ids.second]), {code:"42501"});

await login(ids.second);
assert.deepEqual(await rows("select user_id from public.community_post_likes"), []);
assert.deepEqual(await rows("delete from public.community_post_likes where user_id=$1 returning user_id", [ids.first]), []);
await like();
assert.equal(await count(), 2);
assert.deepEqual(await rows("select user_id from public.community_post_likes"), [{user_id:ids.second}]);
const collection = () => rows(`select p.id from public.community_post_likes l join public.community_posts p on p.id=l.post_id
  where l.user_id=auth.uid() order by l.liked_at desc, l.post_id desc`);
assert.deepEqual(await collection(), [{id:ids.post}]);
await db.query("delete from public.community_post_likes where post_id=$1 and user_id=$2", [ids.post,ids.second]);
assert.equal(await count(), 1);
assert.deepEqual(await rows("select edited_at from public.community_posts where id=$1", [ids.post]), [{edited_at:null}]);

await login(ids.author);
await assert.rejects(db.query("update public.community_posts set like_count=999 where id=$1", [ids.post]), {code:"42501"});
const publicIds = (await rows("select public_id from public.profiles where id=$1", [ids.author]))[0];
await login(ids.second);
await like();
await db.query("insert into public.reader_blocks(blocker_id,reader_id) values ($1,$2)", [ids.second,publicIds.public_id]);
assert.equal(await count(), undefined);
assert.deepEqual(await replies(), []);
assert.deepEqual(await collection(), []);
await assert.rejects(like, {code:"42501"});
await db.query("delete from public.community_post_likes where post_id=$1 and user_id=$2", [ids.post,ids.second]);

await login(null,"anon");
assert.equal(await count(), 1);
await run("reset role");
await db.query("delete from auth.users where id=$1", [ids.first]);
assert.equal(await count(), 0);
await login(ids.author);
await like();
await db.query("delete from public.community_posts where id=$1", [ids.post]);
assert.deepEqual(await rows("select * from public.community_post_likes"), []);
await db.close();
console.log("PASS: DB roles, count, uniqueness, blockers, count tampering, post/account cleanup");
