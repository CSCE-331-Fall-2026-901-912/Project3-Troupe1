UPDATE Employee
SET
    FirstName = $1,
    LastName = $2,
    Position = $3,
    Email = $4
WHERE EmployeeID = $5
RETURNING *;
