using System.ComponentModel.DataAnnotations.Schema;

namespace Core.Domain
{
    [Table("favourite_stop")]
    public class FavouriteStop
    {
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        [Column("id")]
        public int Id { get; set; }

        [Column("user_id")]
        public string User_id { get; set; } = string.Empty;

        [Column("stop_id")]
        public int Stop_id { get; set; }

        [DatabaseGenerated(DatabaseGeneratedOption.Computed)]
        [Column("created_at")]
        public DateTime Created_at { get; set; }
    }
}
