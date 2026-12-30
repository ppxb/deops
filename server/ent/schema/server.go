package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

type Server struct {
	ent.Schema
}

func (Server) Fields() []ent.Field {
	return []ent.Field{
		field.String("name").NotEmpty(),
		field.String("location").Default(""),
		field.Int("revision").Default(1),
		field.String("ingest_token_hash").Optional().Nillable().Unique(),
		field.Time("registered_at").Optional().Nillable(),
		field.Time("last_seen_at").Optional().Nillable(),
		field.Time("created_at").Default(time.Now).Immutable(),
	}
}

func (Server) Edges() []ent.Edge {
	return []ent.Edge{
		edge.To("registration_tokens", RegistrationToken.Type),
	}
}
