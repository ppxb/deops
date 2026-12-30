package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
)

type RegistrationToken struct {
	ent.Schema
}

func (RegistrationToken) Fields() []ent.Field {
	return []ent.Field{
		field.Int("server_id"),
		field.String("token_hash").Unique().NotEmpty(),
		field.Time("expires_at"),
		field.Time("used_at").Optional().Nillable(),
		field.Time("created_at").Default(time.Now).Immutable(),
	}
}

func (RegistrationToken) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("server", Server.Type).
			Ref("registration_tokens").
			Field("server_id").
			Unique().
			Required(),
	}
}
