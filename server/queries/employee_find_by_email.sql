SELECT
    EmployeeID,
    FirstName,
    LastName,
    Position,
    Email
FROM Employee
WHERE LOWER(Email) = LOWER($1);
