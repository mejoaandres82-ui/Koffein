export async function readKitchenOverview(client, { tenantId, locationId, ticketStatus = null }) {
  const result = await client.query(
    "WITH ticket_rows AS (" +
    " SELECT t.ticket_id AS \"ticketId\",t.source_order_id AS \"orderId\",t.status,t.accepted_at AS \"acceptedAt\",t.created_at AS \"createdAt\",t.updated_at AS \"updatedAt\",COALESCE(av.version,0)::bigint AS \"aggregateVersion\"," +
    " COALESCE((SELECT json_agg(json_build_object('lineNumber',l.line_number,'itemId',l.item_id,'name',l.item_name_snapshot,'quantity',l.quantity,'station',l.station) ORDER BY l.line_number) FROM nodaltra_kitchen_ticket_lines l WHERE l.tenant_id=t.tenant_id AND l.location_id=t.location_id AND l.ticket_id=t.ticket_id),'[]'::json) AS lines" +
    " FROM nodaltra_kitchen_tickets t LEFT JOIN nodaltra_aggregate_versions av ON av.tenant_id=t.tenant_id AND av.location_id=t.location_id AND av.aggregate_type='kitchen_ticket' AND av.aggregate_id=t.ticket_id::text" +
    " WHERE t.tenant_id=$1 AND t.location_id=$2 AND ($3::text IS NULL OR t.status=$3)" +
    " ORDER BY CASE t.status WHEN 'queued' THEN 0 WHEN 'preparing' THEN 1 WHEN 'ready' THEN 2 ELSE 3 END,t.accepted_at LIMIT 200" +
    "), incoming_rows AS (" +
    " SELECT o.order_id AS \"orderId\",o.status,o.created_at AS \"createdAt\",o.total_minor AS \"totalMinor\",o.currency,o.channel,o.order_type AS \"orderType\",o.table_reference AS \"tableReference\",o.customer_note AS \"notes\",COALESCE(av.version,0)::bigint AS \"aggregateVersion\"," +
    " COALESCE((SELECT json_agg(json_build_object('lineNumber',l.line_number,'itemId',l.item_id,'name',l.item_name_snapshot,'quantity',l.quantity,'station',l.station) ORDER BY l.line_number) FROM nodaltra_order_lines l WHERE l.tenant_id=o.tenant_id AND l.location_id=o.location_id AND l.order_id=o.order_id),'[]'::json) AS lines" +
    " FROM nodaltra_orders o LEFT JOIN nodaltra_aggregate_versions av ON av.tenant_id=o.tenant_id AND av.location_id=o.location_id AND av.aggregate_type='order' AND av.aggregate_id=o.order_id" +
    " WHERE o.tenant_id=$1 AND o.location_id=$2 AND (o.status='received' OR (o.status='accepted' AND NOT EXISTS (SELECT 1 FROM nodaltra_kitchen_tickets kt WHERE kt.tenant_id=o.tenant_id AND kt.location_id=o.location_id AND kt.source_order_id=o.order_id)))" +
    " ORDER BY o.created_at ASC LIMIT 100" +
    ") SELECT COALESCE((SELECT json_agg(ticket_rows) FROM ticket_rows),'[]'::json) AS tickets,COALESCE((SELECT json_agg(incoming_rows) FROM incoming_rows),'[]'::json) AS \"incomingOrders\"",
    [tenantId, locationId, ticketStatus]
  );
  return result.rows[0] || { tickets: [], incomingOrders: [] };
}