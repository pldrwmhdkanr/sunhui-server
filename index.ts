import { Elysia, t } from "elysia";
import { Database } from "bun:sqlite";

// ==========================================
// 1. 数据库初始化 (使用 Bun 内置 SQLite)
// ==========================================
const db = new Database("form_data.sqlite", { create: true });

// 创建表结构 (SQLite 不支持直接存数组，所以将多选项存为 TEXT 格式的 JSON 字符串)
db.query(`
  CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    company TEXT NOT NULL,
    resource_regions TEXT NOT NULL,
    resource_types TEXT NOT NULL,
    has_experience BOOLEAN NOT NULL,
    recommender TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

// 预编译 SQL 语句以提高性能
const insertSubmission = db.query(`
  INSERT INTO submissions (name, phone, company, resource_regions, resource_types, has_experience, recommender)
  VALUES ($name, $phone, $company, $resourceRegions, $resourceTypes, $hasExperience, $recommender)
  RETURNING id
`);

const getAllSubmissions = db.query(`SELECT * FROM submissions ORDER BY created_at DESC`);

// ==========================================
// 2. Elysia 接口路由定义
// ==========================================
const app = new Elysia()
    // 接口 1: 新增表单数据 (POST /api/submit)
    .post("/api/submit", ({ body }) => {
        try {
            const result = insertSubmission.get({
                $name: body.name,
                $phone: body.phone,
                $company: body.company,
                // 将多选数组转为 JSON 字符串存储
                $resourceRegions: JSON.stringify(body.resourceRegions),
                $resourceTypes: JSON.stringify(body.resourceTypes),
                // SQLite 中没有纯布尔值，存为 1(true) 或 0(false)
                $hasExperience: body.hasExperience ? 1 : 0,
                $recommender: body.recommender
            }) as { id: number };

            return { code: 200, message: "提交成功", data: { id: result.id } };
        } catch (error) {
            return { code: 500, message: "数据库写入失败" };
        }
    }, {
        // 强大的入参校验 (基于 TypeBox)，不符合格式的请求会被直接拦截
        body: t.Object({
            name: t.String({ error: "姓名不能为空" }),
            phone: t.String({ error: "手机号不能为空" }),
            company: t.String({ error: "公司不能为空" }),
            resourceRegions: t.Array(t.String(), { error: "区域必须是数组" }),
            resourceTypes: t.Array(t.String(), { error: "类型必须是数组" }),
            hasExperience: t.Boolean({ error: "是否有经验必须是布尔值" }),
            recommender: t.String()
        })
    })

    // 接口 2: 查询所有表单数据 (GET /api/submissions)
    .get("/api/submissions", () => {
        const records = getAllSubmissions.all() as any[];

        // 将数据库中取出的 JSON 字符串还原回数组，将 0/1 还原回布尔值返回给前端
        const formattedData = records.map(row => ({
            id: row.id,
            name: row.name,
            phone: row.phone,
            company: row.company,
            resourceRegions: JSON.parse(row.resource_regions),
            resourceTypes: JSON.parse(row.resource_types),
            hasExperience: row.has_experience === 1,
            recommender: row.recommender,
            createdAt: row.created_at
        }));

        return { code: 200, message: "获取成功", data: formattedData };
    })

    .listen(3000);

console.log(`🦊 Elysia 服务已启动：http://${app.server?.hostname}:${app.server?.port}`);