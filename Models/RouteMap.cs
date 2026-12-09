namespace TravelBoast.API.Models
{
    public class RouteMap
    {
        public int Id { get; set; }
        public string NomeRota { get; set; } = string.Empty;
        public string PontosIdaJson { get; set; } = "[]";
        public string PontosVoltaJson { get; set; } = "[]";
        public string BloqueiosJson { get; set; } = "[]";
        public int UserId { get; set; }
        public User? User { get; set; }
    }
}