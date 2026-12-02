package repositories

import (
	"accupro/backend/internal/models"
	"database/sql"
)

func Accounts(c *sql.DB) ([]models.Account, error) {
	rows, err := c.Query("SELECT id,code,name,category,normal_balance,is_active FROM accounts ORDER BY code")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.Account{}
	for rows.Next() {
		var a models.Account
		var active int
		if err = rows.Scan(&a.ID, &a.Code, &a.Name, &a.Category, &a.NormalBalance, &active); err != nil {
			return nil, err
		}
		a.IsActive = active == 1
		out = append(out, a)
	}
	return out, rows.Err()
}
func Settings(c *sql.DB) (map[string]string, error) {
	rows, e := c.Query("SELECT key,value FROM app_settings ORDER BY key")
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var k, v string
		if e = rows.Scan(&k, &v); e != nil {
			return nil, e
		}
		out[k] = v
	}
	return out, rows.Err()
}
