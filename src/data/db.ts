// Single source of truth for the sample database.
// Used by the app (tables, animations, expected results) AND by tools/gen-sql.mjs
// which generates the downloadable SQL Server scripts. Keep both in sync automatically.

export type Row = Record<string, string | number | null>

export const departments: Row[] = [
  [1, 'Engineering'], [2, 'Sales'], [3, 'HR'], [4, 'Finance'], [5, 'Support'], [6, 'Legal'],
].map(([DeptId, DeptName]) => ({ DeptId, DeptName }))

// [EmpId, Name, DeptId, ManagerId, Salary, HireDate]
const emp: [number, string, number, number | null, number | null, string][] = [
  [1, 'Asha Rao', 1, null, 150000, '2015-03-01'],
  [2, 'Ben Carter', 1, 1, 120000, '2016-06-15'],
  [3, 'Chloe Diaz', 1, 2, 95000, '2018-01-10'],
  [4, 'Dev Patel', 1, 2, 95000, '2019-09-01'],
  [5, 'Elena Petrova', 1, 3, 70000, '2021-04-12'],
  [6, 'Farid Khan', 2, 1, 110000, '2016-02-20'],
  [7, 'Grace Lee', 2, 6, 80000, '2018-07-07'],
  [8, 'Hiro Tanaka', 2, 6, 80000, '2019-03-03'],
  [9, 'Isla Murphy', 2, 7, 60000, '2022-01-17'],
  [10, 'Jack Wilson', 2, 7, 55000, '2020-10-05'],
  [11, 'Kavya Nair', 3, 1, 90000, '2017-11-11'],
  [12, "Liam O'Brien", 3, 11, 58000, '2020-05-25'],
  [13, 'Mona Saleh', 4, 1, 105000, '2017-08-08'],
  [14, 'Nate Brooks', 4, 13, 72000, '2019-12-02'],
  [15, 'Olivia Chen', 4, 13, null, '2023-02-14'],
  [16, 'Pablo Ruiz', 5, 1, 85000, '2018-10-30'],
  [17, 'Quinn Davis', 5, 16, 52000, '2021-08-19'],
  [18, 'Rita Gomez', 5, 16, 52000, '2022-06-06'],
  [19, 'Sam Okoye', 1, 5, 65000, '2023-07-01'],
  [20, 'Tara Singh', 2, 6, 62000, '2024-01-15'],
]
export const employees: Row[] = emp.map(([EmpId, Name, DeptId, ManagerId, Salary, HireDate]) => ({
  EmpId, Name, DeptId, ManagerId, Salary, HireDate,
}))

// [CustId, Name, City, Country, Email|null, CreatedAt]
const cust: [number, string, string, string, string | null, string][] = [
  [1, 'Alpha Traders', 'Mumbai', 'India', 'alpha@example.com', '2022-01-05'],
  [2, 'Bright Mart', 'Delhi', 'India', null, '2022-02-11'],
  [3, 'City Foods', 'London', 'UK', 'city@example.com', '2022-03-02'],
  [4, 'Delta Retail', 'Manchester', 'UK', 'delta@example.com', '2022-04-19'],
  [5, 'Eco Goods', 'Berlin', 'Germany', 'eco@example.com', '2022-05-23'],
  [6, 'Fresh Basket', 'Munich', 'Germany', 'fresh@example.com', '2022-06-30'],
  [7, 'Global Hub', 'New York', 'USA', 'global@example.com', '2022-07-14'],
  [8, 'Harbor Co', 'Boston', 'USA', 'harbor@example.com', '2022-08-08'],
  [9, 'Indigo Ltd', 'Toronto', 'Canada', 'indigo@example.com', '2022-09-12'],
  [10, 'Jade Stores', 'Vancouver', 'Canada', null, '2022-10-21'],
  [11, 'Kite Supplies', 'Sydney', 'Australia', 'kite@example.com', '2022-11-03'],
  [12, 'Lotus Shop', 'Mumbai', 'India', 'lotus@example.com', '2022-12-15'],
  [13, 'Metro Market', 'New York', 'USA', null, '2023-01-09'],
  [14, 'Nova Mart', 'London', 'UK', 'nova@example.com', '2023-02-27'],
  [15, 'Orbit Retail', 'Paris', 'France', 'orbit@example.com', '2023-03-18'],
  [16, 'Pearl Traders', 'Paris', 'France', null, '2023-04-04'],
  [17, 'Quick Buy', 'Delhi', 'India', 'quick@example.com', '2023-05-29'],
  [18, 'River Goods', 'Boston', 'USA', 'river@example.com', '2023-06-16'],
  [19, 'Sunrise Co', 'Tokyo', 'Japan', 'sunrise@example.com', '2023-07-22'],
  [20, 'Titan Stores', 'Tokyo', 'Japan', 'titan@example.com', '2023-08-30'],
]
export const customers: Row[] = cust.map(([CustId, Name, City, Country, Email, CreatedAt]) => ({
  CustId, Name, City, Country, Email, CreatedAt,
}))

export const categories: Row[] = [
  [1, 'Electronics'], [2, 'Books'], [3, 'Home'], [4, 'Toys'], [5, 'Garden'],
].map(([CatId, CatName]) => ({ CatId, CatName }))

// [ProdId, Name, CatId, Price, Stock]
const prod: [number, string, number, number, number][] = [
  [1, 'Laptop', 1, 1200, 15], [2, 'Phone', 1, 800, 40], [3, 'Headphones', 1, 150, 100],
  [4, 'Monitor', 1, 300, 25], [5, 'SQL Handbook', 2, 45, 200], [6, 'Novel', 2, 20, 300],
  [7, 'Cookbook', 2, 30, 0], [8, 'Desk Lamp', 3, 40, 60], [9, 'Chair', 3, 180, 20],
  [10, 'Blender', 3, 90, 35], [11, 'Puzzle', 4, 25, 80], [12, 'Robot Kit', 4, 110, 10],
]
export const products: Row[] = prod.map(([ProdId, Name, CatId, Price, Stock]) => ({
  ProdId, Name, CatId, Price, Stock,
}))

const addDays = (iso: string, d: number) => {
  const t = new Date(iso + 'T00:00:00Z')
  t.setUTCDate(t.getUTCDate() + d)
  return t.toISOString().slice(0, 10)
}

// Deterministic orders / lines / payments (no randomness => identical everywhere)
const statuses = ['Delivered', 'Delivered', 'Shipped', 'Pending', 'Cancelled']
const methods = ['Card', 'UPI', 'Cash', 'Card']
export const orders: Row[] = []
export const orderLines: Row[] = []
export const payments: Row[] = []
for (let i = 1; i <= 30; i++) {
  const Status = statuses[i % 5]
  const OrderDate = addDays('2024-01-01', i * 9)
  const shipped = Status === 'Delivered' || Status === 'Shipped'
  orders.push({
    OrderId: i, CustId: ((i * 7) % 16) + 1, OrderDate, Status,
    ShipDate: shipped ? addDays(OrderDate, 2) : null,
  })
  const p1 = (i * 3) % 12 + 1
  let p2 = (i * 5 + 4) % 12 + 1
  if (p2 === p1) p2 = (p2 % 12) + 1
  let total = 0
  ;[[p1, (i % 4) + 1], [p2, ((i + 1) % 3) + 1]].forEach(([ProdId, Qty], idx) => {
    const UnitPrice = prod[ProdId - 1][3]
    const Discount = i % 6 === 0 ? 0.1 : 0
    total += Qty * UnitPrice * (1 - Discount)
    orderLines.push({ OrderId: i, LineNo: idx + 1, ProdId, Qty, UnitPrice, Discount })
  })
  if (shipped) {
    payments.push({
      PaymentId: payments.length + 1, OrderId: i, Amount: Math.round(total * 100) / 100,
      Method: methods[i % 4], PaidAt: addDays(OrderDate, 1),
    })
  }
}

export const tables: Record<string, Row[]> = {
  'hr.Departments': departments, 'hr.Employees': employees,
  'shop.Customers': customers, 'shop.Categories': categories, 'shop.Products': products,
  'shop.Orders': orders, 'shop.OrderLines': orderLines, 'shop.Payments': payments,
}
