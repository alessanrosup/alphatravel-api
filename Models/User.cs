namespace TravelBoast.API.Models
{
    public class User
    {
        public int Id { get; set; }
        public string Username { get; set; } = string.Empty;
        public string PasswordHash { get; set; } = string.Empty;
        
        // Relacionamento com as rotas do utilizador
        public ICollection<RouteMap> Routes { get; set; } = new List<RouteMap>();
    }
}