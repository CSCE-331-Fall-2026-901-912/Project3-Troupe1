ALTER TABLE Employee ADD COLUMN IF NOT EXISTS Email VARCHAR(255) UNIQUE;

INSERT INTO Employee (EmployeeID, FirstName, LastName, Position, Email) VALUES
    (13, 'Brayden', 'Adams', 'Manager', 'braydenm2006@tamu.edu'),
    (14, 'Andrew', 'Marroquin', 'Manager', 'andrewemarroquin@tamu.edu'),
    (15, 'Sangjin', 'Park', 'Manager', 'sangjin55233@tamu.edu'),
    (16, 'Stephen', 'Mathai', 'Manager', 'mcmeme150@tamu.edu'),
    (17, 'Guest', 'Reveille', 'Manager', 'reveille.bubbletea@gmail.com')
ON CONFLICT (EmployeeID) DO UPDATE SET Email = EXCLUDED.Email;
