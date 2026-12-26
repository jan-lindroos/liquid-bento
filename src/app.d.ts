declare global {
	namespace App {
		interface Locals {
			// Whether it's the owner who's asking.
			owner: boolean;
		}
	}
}

export {};
