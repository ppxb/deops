package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/schema/field"
)

type MonitorGroup struct {
	ent.Schema
}

func (MonitorGroup) Fields() []ent.Field {
	return []ent.Field{
		field.String("name").NotEmpty().Unique(),
		field.Time("created_at").Default(time.Now).Immutable(),
	}
}
