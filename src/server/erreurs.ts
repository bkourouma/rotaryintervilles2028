export class AccesRefuseError extends Error {
  constructor(message = "Accès refusé.") {
    super(message);
    this.name = "AccesRefuseError";
  }
}
