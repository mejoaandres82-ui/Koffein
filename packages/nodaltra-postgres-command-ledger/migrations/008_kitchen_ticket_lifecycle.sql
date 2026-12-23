CREATE TABLE IF NOT EXISTS nodaltra_kitchen_ticket_transitions (
 tenant_id text NOT NULL, location_id text NOT NULL, transition_id bigint GENERATED ALWAYS AS IDENTITY,
 ticket_id uuid NOT NULL, from_status text NOT NULL, to_status text NOT NULL,
 command_type text NOT NULL, actor_id text NOT NULL, request_id uuid NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,location_id,transition_id),
 FOREIGN KEY(tenant_id,location_id,ticket_id)
   REFERENCES nodaltra_kitchen_tickets(tenant_id,location_id,ticket_id),
 CHECK(from_status IN ('queued','preparing','ready','served','cancelled')),
 CHECK(to_status IN ('queued','preparing','ready','served','cancelled'))
);
ALTER TABLE nodaltra_kitchen_ticket_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE nodaltra_kitchen_ticket_transitions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nodaltra_scope ON nodaltra_kitchen_ticket_transitions;
CREATE POLICY nodaltra_scope ON nodaltra_kitchen_ticket_transitions
 USING(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true))
 WITH CHECK(tenant_id=current_setting('app.tenant_id',true) AND location_id=current_setting('app.location_id',true));
CREATE INDEX IF NOT EXISTS nodaltra_kitchen_transitions_ticket
 ON nodaltra_kitchen_ticket_transitions(tenant_id,location_id,ticket_id,occurred_at);

CREATE OR REPLACE FUNCTION nodaltra_reject_kitchen_transition_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'nodaltra_kitchen_ticket_transitions is append-only' USING ERRCODE='55000';
END $$;
DROP TRIGGER IF EXISTS nodaltra_kitchen_transitions_immutable ON nodaltra_kitchen_ticket_transitions;
CREATE TRIGGER nodaltra_kitchen_transitions_immutable
 BEFORE UPDATE OR DELETE ON nodaltra_kitchen_ticket_transitions
 FOR EACH ROW EXECUTE FUNCTION nodaltra_reject_kitchen_transition_mutation();
