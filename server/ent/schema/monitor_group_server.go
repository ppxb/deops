package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

type MonitorGroupServer struct {
	ent.Schema
}

func (MonitorGroupServer) Fields() []ent.Field {
	return []ent.Field{
		field.Int("group_id"),
		field.Int("server_id"),
		field.Time("created_at").Default(time.Now).Immutable(),
	}
}

func (MonitorGroupServer) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("group_id", "server_id").Unique(),
		index.Fields("server_id"),
	}
}
