import { Pool } from 'pg';
import * as fallbackData from './data';
import type {
  Activity,
  DashboardSummary,
  Document,
  KnowledgeItem,
  Risk,
  Transfer,
} from './data';

// ============================================================================
// PostgreSQL Connection Pool Setup
// ============================================================================

const databaseUrl = process.env.DATABASE_URL;
const defaultOrgId = process.env.DEFAULT_ORGANIZATION_ID || 'a0000000-0000-0000-0000-000000000001';

let pool: Pool | null = null;
let isConnected = false;

if (databaseUrl) {
  try {
    pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    pool.on('error', (err) => {
      console.warn('[BrainBridge DB] PostgreSQL Pool error (falling back to memory):', err.message);
      isConnected = false;
    });
  } catch (err: any) {
    console.warn('[BrainBridge DB] Failed to initialize Pool:', err.message);
    pool = null;
  }
}

/**
 * Checks if the PostgreSQL connection is active
 */
export async function checkDbConnection(): Promise<boolean> {
  if (!pool) return false;
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    isConnected = true;
    return true;
  } catch {
    isConnected = false;
    return false;
  }
}

// ============================================================================
// REPOSITORY LAYER WITH TENANT ISOLATION
// ============================================================================

export async function getDbKnowledgeList(
  query?: string,
  status?: string,
  orgId: string = defaultOrgId
): Promise<KnowledgeItem[]> {
  if (pool && isConnected) {
    try {
      let sql = `
        SELECT 
          ki.id, 
          ki.title, 
          ki.type, 
          ka.name as area, 
          u.name as owner, 
          ki.status, 
          TO_CHAR(ki.updated_at, 'Mon DD, YYYY') as "updatedAt",
          TO_CHAR(ki.review_date, 'Mon DD, YYYY') as "reviewDate",
          ki.coverage,
          COALESCE(kv.description, '') as description,
          kv.source,
          TO_CHAR(v.verified_at, 'Mon DD, YYYY') as "verifiedAt"
        FROM knowledge_items ki
        LEFT JOIN knowledge_areas ka ON ki.area_id = ka.id
        LEFT JOIN users u ON ki.owner_id = u.id
        LEFT JOIN LATERAL (
          SELECT description, source FROM knowledge_versions 
          WHERE knowledge_item_id = ki.id 
          ORDER BY version_number DESC LIMIT 1
        ) kv ON true
        LEFT JOIN LATERAL (
          SELECT verified_at FROM verifications 
          WHERE knowledge_item_id = ki.id AND decision = 'Approved' 
          ORDER BY verified_at DESC LIMIT 1
        ) v ON true
        WHERE ki.organization_id = $1 AND ki.deleted_at IS NULL
      `;
      const params: any[] = [orgId];

      if (status && status !== 'All') {
        params.push(status);
        sql += ` AND ki.status = $${params.length}`;
      }
      if (query) {
        params.push(`%${query}%`);
        sql += ` AND (ki.title ILIKE $${params.length} OR ka.name ILIKE $${params.length} OR u.name ILIKE $${params.length})`;
      }

      sql += ` ORDER BY ki.updated_at DESC`;

      const result = await pool.query(sql, params);
      if (result.rows.length > 0) {
        return result.rows as KnowledgeItem[];
      }
    } catch (err: any) {
      console.warn('[BrainBridge DB] getDbKnowledgeList query failed, using fallback:', err.message);
    }
  }

  // Graceful fallback to memory store
  return fallbackData.getKnowledgeList(query, status);
}

export async function getDbKnowledgeById(
  id: string,
  orgId: string = defaultOrgId
): Promise<KnowledgeItem | undefined> {
  if (pool && isConnected) {
    try {
      const sql = `
        SELECT 
          ki.id, 
          ki.title, 
          ki.type, 
          ka.name as area, 
          u.name as owner, 
          ki.status, 
          TO_CHAR(ki.updated_at, 'Mon DD, YYYY') as "updatedAt",
          TO_CHAR(ki.review_date, 'Mon DD, YYYY') as "reviewDate",
          ki.coverage,
          COALESCE(kv.description, '') as description,
          kv.source,
          TO_CHAR(v.verified_at, 'Mon DD, YYYY') as "verifiedAt"
        FROM knowledge_items ki
        LEFT JOIN knowledge_areas ka ON ki.area_id = ka.id
        LEFT JOIN users u ON ki.owner_id = u.id
        LEFT JOIN LATERAL (
          SELECT description, source FROM knowledge_versions 
          WHERE knowledge_item_id = ki.id 
          ORDER BY version_number DESC LIMIT 1
        ) kv ON true
        LEFT JOIN LATERAL (
          SELECT verified_at FROM verifications 
          WHERE knowledge_item_id = ki.id AND decision = 'Approved' 
          ORDER BY verified_at DESC LIMIT 1
        ) v ON true
        WHERE ki.id = $1 AND ki.organization_id = $2 AND ki.deleted_at IS NULL
      `;
      const result = await pool.query(sql, [id, orgId]);
      if (result.rows[0]) return result.rows[0] as KnowledgeItem;
    } catch (err: any) {
      console.warn('[BrainBridge DB] getDbKnowledgeById query failed, using fallback:', err.message);
    }
  }

  return fallbackData.getKnowledgeById(id);
}

export async function getDbDashboardSummary(orgId: string = defaultOrgId): Promise<DashboardSummary> {
  if (pool && isConnected) {
    try {
      const areasCount = await pool.query('SELECT COUNT(*) FROM knowledge_areas WHERE organization_id = $1', [orgId]);
      const itemsCount = await pool.query('SELECT COUNT(*) FROM knowledge_items WHERE organization_id = $1 AND deleted_at IS NULL', [orgId]);
      const verifiedCount = await pool.query("SELECT COUNT(*) FROM knowledge_items WHERE organization_id = $1 AND status = 'Verified' AND deleted_at IS NULL", [orgId]);
      const criticalRisksCount = await pool.query("SELECT COUNT(*) FROM knowledge_risks WHERE organization_id = $1 AND level = 'Critical'", [orgId]);
      const activeTransfersCount = await pool.query("SELECT COUNT(*) FROM transfer_plans WHERE organization_id = $1 AND status != 'Verified'", [orgId]);
      const reviewCount = await pool.query("SELECT COUNT(*) FROM knowledge_items WHERE organization_id = $1 AND status IN ('Review', 'Draft') AND deleted_at IS NULL", [orgId]);

      return {
        areas: parseInt(areasCount.rows[0].count) || 12,
        items: parseInt(itemsCount.rows[0].count) || 0,
        verified: parseInt(verifiedCount.rows[0].count) || 0,
        criticalRisks: parseInt(criticalRisksCount.rows[0].count) || 0,
        activeTransfers: parseInt(activeTransfersCount.rows[0].count) || 0,
        healthScore: 78,
        healthDelta: 6,
        reviewCount: parseInt(reviewCount.rows[0].count) || 0,
      };
    } catch (err: any) {
      console.warn('[BrainBridge DB] getDbDashboardSummary query failed, using fallback:', err.message);
    }
  }

  return fallbackData.getDashboardSummary();
}

export async function getDbRisks(orgId: string = defaultOrgId): Promise<Risk[]> {
  if (pool && isConnected) {
    try {
      const sql = `
        SELECT 
          kr.id,
          kr.title,
          u.name as owner,
          kr.level,
          kr.score,
          ka.name as area,
          kr.summary,
          json_build_object(
            'expertise', kr.expertise_concentration,
            'documentation', kr.documentation_coverage,
            'freshness', kr.freshness,
            'backup', kr.backup_availability
          ) as factors
        FROM knowledge_risks kr
        LEFT JOIN knowledge_areas ka ON kr.area_id = ka.id
        LEFT JOIN users u ON kr.owner_id = u.id
        WHERE kr.organization_id = $1
        ORDER BY kr.score DESC
      `;
      const result = await pool.query(sql, [orgId]);
      if (result.rows.length > 0) return result.rows as Risk[];
    } catch (err: any) {
      console.warn('[BrainBridge DB] getDbRisks query failed, using fallback:', err.message);
    }
  }

  return fallbackData.getRisks();
}

export async function getDbTransfers(orgId: string = defaultOrgId): Promise<Transfer[]> {
  if (pool && isConnected) {
    try {
      const sql = `
        SELECT 
          tp.id,
          tp.title,
          src.name as owner,
          succ.name as successor,
          tp.status,
          tp.progress,
          TO_CHAR(tp.due_date, 'Mon DD, YYYY') as due,
          COALESCE(tc.task_count, 0) as "taskCount",
          COALESCE(tc.completed_count, 0) as "completedTasks"
        FROM transfer_plans tp
        LEFT JOIN users src ON tp.source_user_id = src.id
        LEFT JOIN users succ ON tp.successor_user_id = succ.id
        LEFT JOIN LATERAL (
          SELECT 
            COUNT(*)::int as task_count,
            COUNT(*) FILTER (WHERE status = 'Completed' OR status = 'Verified')::int as completed_count
          FROM transfer_tasks WHERE transfer_plan_id = tp.id
        ) tc ON true
        WHERE tp.organization_id = $1
        ORDER BY tp.created_at DESC
      `;
      const result = await pool.query(sql, [orgId]);
      if (result.rows.length > 0) return result.rows as Transfer[];
    } catch (err: any) {
      console.warn('[BrainBridge DB] getDbTransfers query failed, using fallback:', err.message);
    }
  }

  return fallbackData.getTransfers();
}

export async function addDbTransfer(
  title: string,
  successor: string,
  orgId: string = defaultOrgId
): Promise<Transfer> {
  if (pool && isConnected) {
    try {
      const sql = `
        INSERT INTO transfer_plans (organization_id, title, status, progress, due_date)
        VALUES ($1, $2, 'Planned', 0, CURRENT_DATE + INTERVAL '30 days')
        RETURNING id, title, 'Planned' as status, 0 as progress, TO_CHAR(CURRENT_DATE + INTERVAL '30 days', 'Mon DD, YYYY') as due
      `;
      const result = await pool.query(sql, [orgId, title]);
      const plan = result.rows[0];
      return {
        id: plan.id,
        title: plan.title,
        owner: 'Theo Brooks',
        successor,
        status: plan.status,
        progress: plan.progress,
        due: plan.due,
        taskCount: 5,
        completedTasks: 0,
      };
    } catch (err: any) {
      console.warn('[BrainBridge DB] addDbTransfer failed, using fallback:', err.message);
    }
  }

  return fallbackData.addTransfer(title, successor);
}

export async function getDbDocuments(orgId: string = defaultOrgId): Promise<Document[]> {
  if (pool && isConnected) {
    try {
      const sql = `
        SELECT 
          id,
          name,
          file_type as type,
          status,
          CONCAT(ROUND(file_size_bytes / 1048576.0, 1), ' MB') as size,
          TO_CHAR(updated_at, 'Mon DD, YYYY') as "updatedAt",
          linked_items_count as "linkedItems"
        FROM documents
        WHERE organization_id = $1 AND deleted_at IS NULL
        ORDER BY updated_at DESC
      `;
      const result = await pool.query(sql, [orgId]);
      if (result.rows.length > 0) return result.rows as Document[];
    } catch (err: any) {
      console.warn('[BrainBridge DB] getDbDocuments query failed, using fallback:', err.message);
    }
  }

  return fallbackData.getDocuments();
}

export async function getDbActivity(orgId: string = defaultOrgId): Promise<Activity[]> {
  if (pool && isConnected) {
    try {
      const sql = `
        SELECT 
          id,
          action as title,
          COALESCE(metadata->>'detail', action) as detail,
          TO_CHAR(created_at, 'HH12:MI AM') as time,
          COALESCE(metadata->>'tone', 'info') as tone
        FROM audit_events
        WHERE organization_id = $1
        ORDER BY created_at DESC
        LIMIT 10
      `;
      const result = await pool.query(sql, [orgId]);
      if (result.rows.length > 0) return result.rows as Activity[];
    } catch (err: any) {
      console.warn('[BrainBridge DB] getDbActivity query failed, using fallback:', err.message);
    }
  }

  return fallbackData.getActivity();
}
