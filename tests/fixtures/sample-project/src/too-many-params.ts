/**
 * Sample file with functions that have too many parameters
 */

// This function has too many parameters (7 > 4)
export function createUser(
  firstName: string,
  lastName: string,
  email: string,
  age: number,
  address: string,
  city: string,
  country: string
): { firstName: string; lastName: string; email: string; age: number; address: string; city: string; country: string } {
  return {
    firstName,
    lastName,
    email,
    age,
    address,
    city,
    country
  };
}

// Better approach with options object
interface CreateProductOptions {
  name: string;
  price: number;
  description?: string;
  category?: string;
}

export function createProduct(options: CreateProductOptions): { name: string; price: number; description?: string; category?: string } {
  return {
    name: options.name,
    price: options.price,
    description: options.description,
    category: options.category
  };
}

// Another function with too many parameters
export function sendEmail(
  to: string,
  from: string,
  subject: string,
  body: string,
  cc: string[],
  bcc: string[],
  attachments: unknown[]
): void {
  console.log(`Sending email from ${from} to ${to}`);
  // Implementation would go here
}
