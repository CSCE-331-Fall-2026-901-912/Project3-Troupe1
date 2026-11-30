INSERT INTO Employee (
    EmployeeID,
    FirstName,
    LastName,
    Position,
    Email
)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;
