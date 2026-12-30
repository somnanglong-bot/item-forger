// Mirrors public/schemas/content.schema.en.json (Vạn Kiếp Tu Tiên content_keys: en)
export const CONTENT_SCHEMA = {
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Vạn Kiếp Tu Tiên item and set schema (content_keys: en)",
  "anyOf": [
    {
      "type": "array",
      "items": {
        "$ref": "#/$defs/entry"
      }
    },
    {
      "$ref": "#/$defs/entry"
    }
  ],
  "$defs": {
    "entry": {
      "type": "object",
      "required": [
        "id"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z_]+(\\.[a-z0-9_]+)+$"
        },
        "name": {
          "type": "string"
        },
        "description": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "type": {
          "type": "string"
        },
        "grade_level": {
          "type": "integer",
          "minimum": 1,
          "maximum": 8
        },
        "realm": {
          "type": "integer",
          "minimum": 0,
          "maximum": 5
        },
        "element": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "price": {
          "type": "number",
          "minimum": 0
        },
        "shape": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "tag": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "weapon_kind": {
          "type": "string",
          "enum": [
            "sword",
            "saber",
            "heavy_weapon",
            "hidden_weapon"
          ]
        },
        "spiritual_power": {
          "type": "number",
          "minimum": 0
        },
        "hint": {
          "type": "string"
        },
        "familiar": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "object"
            },
            {
              "type": "array"
            }
          ]
        },
        "passives": {
          "type": "object",
          "properties": {
            "max_hp": {
              "type": "number"
            },
            "body_guard": {
              "type": "number"
            },
            "spell_power": {
              "type": "number"
            },
            "cultivation_speed": {
              "type": "number"
            },
            "breakthrough": {
              "type": "number"
            },
            "concealment": {
              "type": "number"
            },
            "heart_demon_resistance": {
              "type": "number"
            },
            "tested_stat": {
              "type": "object",
              "properties": {
                "divine_sense": {
                  "type": "number"
                },
                "comprehension": {
                  "type": "number"
                },
                "constitution": {
                  "type": "number"
                },
                "dao_heart": {
                  "type": "number"
                },
                "luck": {
                  "type": "number"
                },
                "agility": {
                  "type": "number"
                }
              }
            }
          }
        },
        "skills": {
          "anyOf": [
            {
              "$ref": "#/$defs/skill"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/skill"
              }
            }
          ]
        },
        "set_items": {
          "type": "array",
          "minItems": 2,
          "maxItems": 5,
          "items": {
            "type": "string",
            "pattern": "^item\\.[a-z0-9_]+$"
          }
        },
        "set_tiers": {
          "type": "object"
        },
        "momentum_stacks": {
          "type": "integer",
          "minimum": 2,
          "maximum": 4
        }
      }
    },
    "skill": {
      "type": "object",
      "required": [
        "name",
        "skill_type",
        "skill_power"
      ],
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1
        },
        "skill_type": {
          "anyOf": [
            {
              "type": "string",
              "enum": [
                "attack",
                "defense",
                "healing",
                "crowd_control"
              ]
            },
            {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "attack",
                  "defense",
                  "healing",
                  "crowd_control"
                ]
              }
            }
          ]
        },
        "skill_power": {
          "type": "number",
          "minimum": 0
        },
        "fee": {
          "type": "number",
          "minimum": 0
        },
        "cooldown": {
          "type": "integer",
          "minimum": 0
        },
        "charge": {
          "type": "number",
          "minimum": 0
        },
        "burn": {
          "type": "number",
          "minimum": 0
        },
        "scope": {
          "type": "string",
          "enum": [
            "all",
            "allies",
            "self",
            "spread",
            "weakest"
          ]
        },
        "effects": {
          "anyOf": [
            {
              "type": "object"
            },
            {
              "type": "array",
              "items": {
                "type": "object"
              }
            }
          ]
        }
      }
    }
  }
} as const;
